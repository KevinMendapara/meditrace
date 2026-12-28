"""
Generate printable demo QR codes & mandatory 5-pack offline hackathon test sheet.

Outputs to `qr-codes/`:
  - Individual high-resolution PNG QR codes for:
      1. Valid signed manufacturer record (CF25071)
      2. Invalid / tampered QR signature
      3. Expired medicine (CF24001-EXP)
      4. Listed CDSCO failing alert batch #1 (from extracted June 2025 Spurious PDF)
      5. Listed CDSCO failing alert batch #2 (from extracted June 2025 Central NSQ PDF)
      6. Suspicious / duplicated package identifier
      7. Three non-listed batches for the mandatory offline 5-pack demo
  - Printable HTML sheet (`qr-codes/index.html`) ready to print or scan off screen
  - JSON manifest (`qr-codes/manifest.json`) served by `/api/qr-codes`
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import qrcode

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
OUT = ROOT / "qr-codes"
PUBLIC_OUT = ROOT / "frontend" / "public" / "qr-codes"

sys.path.insert(0, str(BACKEND))

from sqlalchemy import select
from app.database import Base, SessionLocal, engine
from app.models import Batch, CdscoAlert, Package
from app.seed import seed_database


def make_qr_png(payload: str, target: Path) -> None:
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=3)
    qr.add_data(payload)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0F172A", back_color="#FFFFFF")
    img.save(target)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    PUBLIC_OUT.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        seed_database(db)

        valid_pkg = db.execute(select(Package).join(Batch).where(Batch.batch_number == "CF25071").limit(1)).scalar_one()
        exp_pkg = db.execute(select(Package).join(Batch).where(Batch.batch_number == "CF24001-EXP").limit(1)).scalar_one()
        rec_pkg = db.execute(select(Package).join(Batch).where(Batch.batch_number == "PG25019-RCL").limit(1)).scalar_one()
        dup_pkg = db.execute(select(Package).join(Batch).where(Batch.batch_number == "CF25071").offset(1).limit(1)).scalar_one()
        nonlisted_pkg2 = db.execute(select(Package).join(Batch).where(Batch.batch_number.like("MT%")).limit(1)).scalar_one()

        spurious = db.execute(
            select(CdscoAlert).where(CdscoAlert.publication_status == "approved", CdscoAlert.alert_type == "SPURIOUS", CdscoAlert.reporting_month == "2025-06").limit(1)
        ).scalar_one()
        nsq = db.execute(
            select(CdscoAlert).where(CdscoAlert.publication_status == "approved", CdscoAlert.alert_type == "NSQ_CENTRAL", CdscoAlert.reporting_month == "2025-06").limit(1)
        ).scalar_one()

        # Tamper last 6 characters of Ed25519 signature
        tampered_payload = valid_pkg.qr_payload[:-6] + ("AAAAAA" if not valid_pkg.qr_payload.endswith("AAAAAA") else "BBBBBB")

        specs = [
            {
                "id": "01_valid_manufacturer_record",
                "title": "Valid Manufacturer Record (Signed Ed25519)",
                "category": "Demo Kit · Non-Listed Pack #1",
                "expected_status": "MANUFACTURER RECORD VERIFIED",
                "expected_alert": "NOT LISTED",
                "batch_number": valid_pkg.batch.batch_number,
                "product_name": valid_pkg.batch.medicine.name,
                "notes": "Demo pack — signed Ed25519 identifier; proves code integrity only, not physical safety.",
                "payload": valid_pkg.qr_payload,
            },
            {
                "id": "02_tampered_invalid_signature",
                "title": "Invalid / Tampered Package Identifier",
                "category": "Security Test",
                "expected_status": "SUSPICIOUS PACKAGE",
                "expected_alert": "NOT LISTED",
                "batch_number": valid_pkg.batch.batch_number,
                "product_name": valid_pkg.batch.medicine.name,
                "notes": "Ed25519 signature bytes altered — verifier must reject signature immediately.",
                "payload": tampered_payload,
            },
            {
                "id": "03_expired_medicine",
                "title": "Expired Medicine (Signed)",
                "category": "Demo Kit · Non-Listed Pack #2",
                "expected_status": "EXPIRED",
                "expected_alert": "NOT LISTED",
                "batch_number": exp_pkg.batch.batch_number,
                "product_name": exp_pkg.batch.medicine.name,
                "notes": "Expiry date has passed — flagged EXPIRED even with valid manufacturer signature.",
                "payload": exp_pkg.qr_payload,
            },
            {
                "id": "04_listed_cdsco_spurious",
                "title": "Listed Failing Batch #1 (Spurious)",
                "category": "Offline Demo · Listed Pack #1",
                "expected_status": "SUSPICIOUS PACKAGE",
                "expected_alert": "MATCH",
                "batch_number": spurious.batch_number_original,
                "product_name": spurious.product_name_original,
                "notes": f"Real CDSCO PDF extract: {spurious.source_file} p.{spurious.source_page} ({spurious.reporting_label}).",
                "payload": json.dumps({
                    "product_name": spurious.product_name_original,
                    "batch_number": spurious.batch_number_original,
                    "manufacturer": spurious.manufacturer_original,
                    "expiry_date": spurious.expiry_date.isoformat() if spurious.expiry_date else None,
                }),
            },
            {
                "id": "05_listed_cdsco_nsq",
                "title": "Listed Failing Batch #2 (NSQ Central)",
                "category": "Offline Demo · Listed Pack #2",
                "expected_status": "SUSPICIOUS PACKAGE",
                "expected_alert": "MATCH",
                "batch_number": nsq.batch_number_original,
                "product_name": nsq.product_name_original,
                "notes": f"Real CDSCO PDF extract: {nsq.source_file} p.{nsq.source_page} ({nsq.reporting_label}).",
                "payload": json.dumps({
                    "product_name": nsq.product_name_original,
                    "batch_number": nsq.batch_number_original,
                    "manufacturer": nsq.manufacturer_original,
                    "expiry_date": nsq.expiry_date.isoformat() if nsq.expiry_date else None,
                }),
            },
            {
                "id": "06_recalled_batch",
                "title": "Manufacturer Active Recall",
                "category": "Recall Workflow Test",
                "expected_status": "SUSPICIOUS PACKAGE",
                "expected_alert": "NOT LISTED",
                "batch_number": rec_pkg.batch.batch_number,
                "product_name": rec_pkg.batch.medicine.name,
                "notes": "Demo recall RCL-DEMO-2026-01 active — triggers alert even when not in CDSCO PDF ledger.",
                "payload": rec_pkg.qr_payload,
            },
            {
                "id": "07_duplicate_serial_test",
                "title": "Suspicious / Repeated Serial Scan Test",
                "category": "Anti-Cloning Test",
                "expected_status": "SUSPICIOUS PACKAGE (after 2nd scan)",
                "expected_alert": "NOT LISTED",
                "batch_number": dup_pkg.batch.batch_number,
                "product_name": dup_pkg.batch.medicine.name,
                "notes": "Scan this QR 3 times to trigger repeated-serial anomaly detection.",
                "payload": dup_pkg.qr_payload,
            },
            {
                "id": "08_nonlisted_clean_pack3",
                "title": "Unlisted Batch (Clean Demo Pack #3)",
                "category": "Offline Demo · Non-Listed Pack #3",
                "expected_status": "MANUFACTURER RECORD VERIFIED",
                "expected_alert": "NOT LISTED",
                "batch_number": nonlisted_pkg2.batch.batch_number,
                "product_name": nonlisted_pkg2.batch.medicine.name,
                "notes": "Must display mandatory NOT LISTED disclaimer when scanned offline or online.",
                "payload": nonlisted_pkg2.qr_payload,
            },
        ]

        manifest = []
        cards_html = []
        for s in specs:
            fname = f"{s['id']}.png"
            make_qr_png(s["payload"], OUT / fname)
            make_qr_png(s["payload"], PUBLIC_OUT / fname)
            item = {**s, "image_url": f"/qr-codes/{fname}"}
            manifest.append(item)
            badge_color = "#DC2626" if "SUSPICIOUS" in s["expected_status"] else "#D97706" if "EXPIRED" in s["expected_status"] else "#087F78"
            cards_html.append(
                f"""
                <div class="card">
                  <div class="cat">{s['category']}</div>
                  <h3>{s['title']}</h3>
                  <img src="{fname}" alt="{s['title']}" />
                  <div class="meta"><b>Batch:</b> {s['batch_number']}</div>
                  <div class="meta"><b>Product:</b> {s['product_name'][:55]}</div>
                  <div class="badges">
                    <span class="badge" style="background:{badge_color}18;color:{badge_color}">{s['expected_status']}</span>
                    <span class="badge" style="background:#2563EB18;color:#2563EB">{s['expected_alert']}</span>
                  </div>
                  <p class="note">{s['notes']}</p>
                </div>
                """
            )

        (OUT / "manifest.json").write_text(json.dumps({"items": manifest}, indent=2), encoding="utf-8")
        html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>MediTrace — Printable Demo & Offline Test QR Codes</title>
  <style>
    body {{ font-family: Inter, system-ui, sans-serif; background: #F5F7FA; color: #0F172A; margin: 0; padding: 28px; }}
    header {{ max-width: 1100px; margin: 0 auto 24px; display: flex; justify-content: space-between; align-items: end; border-bottom: 2px solid #087F78; padding-bottom: 14px; }}
    h1 {{ margin: 0; color: #087F78; font-size: 26px; }}
    .sub {{ font-size: 13px; color: #475569; margin-top: 4px; }}
    .grid {{ max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px; }}
    .card {{ background: #fff; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px; text-align: center; break-inside: avoid; }}
    .cat {{ font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #087F78; }}
    h3 {{ font-size: 14px; margin: 6px 0 10px; }}
    img {{ width: 190px; height: 190px; margin: 6px auto 10px; display: block; border: 1px solid #F1F5F9; border-radius: 8px; }}
    .meta {{ font-size: 12px; color: #334155; margin: 2px 0; }}
    .badges {{ display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin: 10px 0 8px; }}
    .badge {{ font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 999px; }}
    .note {{ font-size: 11px; color: #64748B; line-height: 1.45; margin: 0; }}
    .print-btn {{ background: #087F78; color: #fff; border: 0; padding: 10px 16px; border-radius: 8px; cursor: pointer; font-weight: 600; }}
    footer {{ max-width: 1100px; margin: 24px auto 0; font-size: 12px; color: #64748B; text-align: center; }}
    @media print {{ .print-btn {{ display: none; }} body {{ background: #fff; padding: 10px; }} }}
  </style>
</head>
<body>
  <header>
    <div>
      <h1>MediTrace Printable QR Test Pack</h1>
      <div class="sub">INCURSION 2027 · Track FH-2 Health · Includes valid, invalid, expired, recalled, duplicate, and real CDSCO failing batches.</div>
    </div>
    <button class="print-btn" onclick="window.print()">Print QR Sheet</button>
  </header>
  <div class="grid">{''.join(cards_html)}</div>
  <footer>Important: QR verification alone does not prove physical medicine authenticity or safety. Fictional demo batches are labelled; listed failing batches cite the supplied CDSCO PDF source files and pages.</footer>
</body>
</html>"""
        (OUT / "index.html").write_text(html, encoding="utf-8")
        print(f"Generated {len(specs)} printable QR PNGs + index.html in {OUT}")


if __name__ == "__main__":
    main()
