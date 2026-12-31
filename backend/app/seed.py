"""
Idempotent database seeding for MediTrace.

Populates:
  - 5 RBAC roles + demo user accounts for all roles (password: demo123)
  - Clearly labelled FICTIONAL demonstration supply chain data:
      * 3 manufacturers
      * 5 retailers
      * 3 wholesalers
      * 30 medicines (with supplied demo storage/contraindications/warnings)
      * 100 batches (active, expiring soon, expired, and recalled)
      * 300 unique serialized packages signed with real Ed25519 keys
      * inventory, purchases, sales, shipments, shipment events (manual + simulated_rfid),
        RFID tags, quality reports (with SHA-256 digests), complaints, recalls,
        quarantine logs, notifications, scan history, and hash-chained audit logs
  - REAL extracted CDSCO NSQ & Spurious drug alerts from `datasets/processed/cdsco_alerts.json`
    (with source filename, PDF page number, reporting month, and source URL preserved).
    A small subset of 12 rows is kept in `staged` state so the Admin review workflow
    can immediately demonstrate human-in-the-loop approval before publication.
"""

from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import CDSCO_PROCESSED_JSON
from app.models import (
    Batch,
    CdscoAlert,
    Complaint,
    DatasetVersion,
    Inventory,
    Manufacturer,
    Medicine,
    Notification,
    Package,
    Purchase,
    QualityReport,
    QuarantineLog,
    Recall,
    Retailer,
    RfidTag,
    Role,
    Sale,
    ScanHistory,
    Shipment,
    ShipmentEvent,
    User,
    Wholesaler,
)
from app.security import hash_password, sha256_hex, sign_package_payload, write_audit_log
from app.verification import normalize_batch_ocr

ROLE_DEFS = [
    ("consumer", "Consumer / Patient", "Scan, verify medicines, view history, register complaints", {"scan": True, "complaint": True}),
    ("retailer", "Retailer / Medical Shop", "Manage batch inventory, sales, purchases, quarantine, recalls", {"inventory": True, "sales": True, "quarantine": True}),
    ("wholesaler", "Wholesaler / Distributor", "Manage shipments, handovers, simulated RFID scans, warehouse stock", {"shipments": True, "rfid_sim": True}),
    ("manufacturer", "Manufacturer / Company", "Register medicines, batches, signed QRs, lab reports, recalls, complaints", {"products": True, "batches": True, "qr": True, "recalls": True}),
    ("admin", "Super Admin", "Manage users, verify manufacturers, CDSCO PDF ingestion & review, audit logs", {"admin": True, "cdsco_review": True, "audit": True}),
]

DEMO_MED_CATALOG = [
    ("Cefarin", "Cefixime", "200 mg", "Tablet", "Antibiotic", "Store below 25°C in a dry place protected from light.", "Demo record: Cephalosporin antibiotic product.", "Hypersensitivity to cephalosporins (demo reference).", "Prescription-only medicine (demo reference)."),
    ("Pyrocalm", "Paracetamol", "500 mg", "Tablet", "Analgesic", "Store below 30°C away from moisture.", "Demo record: Antipyretic and analgesic tablet.", "Severe hepatic impairment (demo reference).", "Do not exceed labeled daily limit (demo reference)."),
    ("Pantogard", "Pantoprazole", "40 mg", "Tablet", "Gastrointestinal", "Keep tightly closed below 25°C.", "Demo record: Proton pump inhibitor delayed-release tablet.", "Known hypersensitivity to substituted benzimidazoles (demo reference).", "Swallow whole; do not crush (demo reference)."),
    ("Amoxcure", "Amoxicillin + Clavulanic Acid", "625 mg", "Tablet", "Antibiotic", "Store below 25°C in original blister pack.", "Demo record: Broad-spectrum beta-lactam antibiotic.", "History of penicillin-related jaundice/allergy (demo reference).", "Keep out of reach of children (demo reference)."),
    ("Cardiozen", "Amlodipine", "5 mg", "Tablet", "Cardiovascular", "Store at 15–25°C in a dry container.", "Demo record: Calcium channel blocker tablet.", "Severe hypotension (demo reference).", "Regular monitoring advised per supplied record (demo reference)."),
    ("GlycoShield", "Metformin", "500 mg", "Tablet", "Diabetes", "Store below 30°C away from heat.", "Demo record: Biguanide antihyperglycemic tablet.", "Severe renal impairment (demo reference).", "Dispense only against valid prescription (demo reference)."),
    ("Atorlite", "Atorvastatin", "10 mg", "Tablet", "Cardiovascular", "Store below 25°C.", "Demo record: Lipid-lowering statin tablet.", "Active liver disease (demo reference).", "Check batch expiry before dispensing (demo reference)."),
    ("Azithra", "Azithromycin", "500 mg", "Tablet", "Antibiotic", "Store in a cool dry place below 30°C.", "Demo record: Macrolide antibiotic tablet.", "History of cholestatic jaundice with prior use (demo reference).", "Do not use if blister seal is damaged (demo reference)."),
    ("CetriCare", "Cetirizine", "10 mg", "Tablet", "Antihistamine", "Store below 25°C protected from moisture.", "Demo record: Second-generation antihistamine.", "End-stage renal disease (demo reference).", "May cause drowsiness (demo reference)."),
    ("MontiAir", "Montelukast + Levocetirizine", "10/5 mg", "Tablet", "Respiratory", "Protect from light and moisture below 25°C.", "Demo record: Combination respiratory tablet.", "Hypersensitivity to components (demo reference).", "Store in original strip (demo reference)."),
    ("DoloRelief", "Ibuprofen", "400 mg", "Tablet", "Analgesic", "Store below 25°C.", "Demo record: NSAID analgesic tablet.", "Active peptic ulcer (demo reference).", "Verify label seal before use (demo reference)."),
    ("OmeSafe", "Omeprazole", "20 mg", "Capsule", "Gastrointestinal", "Store below 25°C in dry place.", "Demo record: Gastro-resistant capsule.", "Hypersensitivity to benzimidazoles (demo reference).", "Protect from humidity (demo reference)."),
    ("LosarBeat", "Losartan", "50 mg", "Tablet", "Cardiovascular", "Store below 30°C.", "Demo record: Angiotensin II receptor blocker.", "Pregnancy (demo reference).", "Check manufacturer batch record (demo reference)."),
    ("TelsiPlus", "Telmisartan + Hydrochlorothiazide", "40/12.5 mg", "Tablet", "Cardiovascular", "Store in moisture-proof pack below 25°C.", "Demo record: Antihypertensive combination tablet.", "Anuria or severe hepatic impairment (demo reference).", "Keep tightly sealed (demo reference)."),
    ("DexaPoint", "Dexamethasone Sodium Phosphate", "4 mg/ml", "Injection", "Steroid", "Store below 25°C; do not freeze.", "Demo record: Corticosteroid injection vial.", "Systemic fungal infections (demo reference).", "Inspect for particulate matter prior to use (demo reference)."),
    ("NeuroVita", "Methylcobalamin", "1500 mcg", "Injection", "Vitamin", "Store protected from light below 25°C.", "Demo record: Vitamin B12 injectable solution.", "Known allergy to cobalamins (demo reference).", "Do not use if discolored (demo reference)."),
    ("TranexAid", "Tranexamic Acid", "500 mg", "Tablet", "Hemostatic", "Store below 30°C.", "Demo record: Antifibrinolytic tablet.", "Active thromboembolic disease (demo reference).", "Prescription required (demo reference)."),
    ("HydraDextro", "Dextrose IV", "5% w/v", "Infusion", "IV Fluid", "Store below 30°C; do not freeze.", "Demo record: Sterile intravenous dextrose infusion.", "Hyperglycemia / fluid overload (demo reference).", "Discard if solution is cloudy or bottle leaks (demo reference)."),
    ("SaliPure", "Sodium Chloride IV", "0.9% w/v", "Infusion", "IV Fluid", "Store at room temperature below 30°C.", "Demo record: Isotonic sterile saline infusion.", "Hypernatremia (demo reference).", "Single-dose sterile container (demo reference)."),
    ("FeroLift", "Iron Sucrose", "100 mg/5ml", "Injection", "Hematology", "Store between 4°C and 25°C.", "Demo record: Intravenous iron preparation.", "Iron overload syndromes (demo reference).", "Do not freeze (demo reference)."),
    ("RespFlow", "Salbutamol + Ambroxol", "100 ml", "Syrup", "Respiratory", "Store below 25°C away from sunlight.", "Demo record: Bronchodilator & mucolytic oral liquid.", "Tachyarrhythmias (demo reference).", "Shake well before use per supplied info (demo reference)."),
    ("HepShield", "Heparin Sodium Ointment", "20 g", "Ointment", "Topical", "Store below 25°C; replace cap tightly.", "Demo record: Topical anticoagulant ointment.", "Open bleeding wounds (demo reference).", "External use only (demo reference)."),
    ("RosuClear", "Rosuvastatin + Fenofibrate", "10/160 mg", "Tablet", "Cardiovascular", "Store below 25°C protected from light.", "Demo record: Lipid-modifying combination tablet.", "Active liver or severe kidney disease (demo reference).", "Do not use past expiry (demo reference)."),
    ("CalciMax", "Calcium Aspartate + Calcitriol", "500 mg", "Tablet", "Supplement", "Store below 25°C in dry place.", "Demo record: Mineral & vitamin D3 supplement.", "Hypercalcemia (demo reference).", "Keep out of direct sunlight (demo reference)."),
    ("VitBComp", "Vitamin B Complex", "2 ml", "Injection", "Vitamin", "Store in cool, dark place.", "Demo record: Parenteral B-complex formulation.", "Hypersensitivity to thiamine (demo reference).", "Inspect ampoule clarity (demo reference)."),
    ("CiproGuard", "Ciprofloxacin", "500 mg", "Tablet", "Antibiotic", "Store below 30°C.", "Demo record: Fluoroquinolone antibiotic.", "Tendon disorders linked to quinolones (demo reference).", "Check batch record before dispensing (demo reference)."),
    ("Rabesoft", "Rabeprazole + Domperidone", "20/30 mg", "Capsule", "Gastrointestinal", "Store below 25°C away from moisture.", "Demo record: Enteric-coated GI capsule.", "GI hemorrhage or obstruction (demo reference).", "Keep in original strip (demo reference)."),
    ("Dicloflex", "Diclofenac Sodium", "50 mg", "Tablet", "Analgesic", "Store below 25°C.", "Demo record: Anti-inflammatory tablet.", "Severe heart failure or ulcer (demo reference).", "Confirm batch status (demo reference)."),
    ("KetoClean", "Ketoconazole + Zinc Pyrithione", "100 ml", "Shampoo", "Dermatology", "Store below 30°C; avoid freezing.", "Demo record: Medicated antifungal shampoo.", "Broken scalp skin (demo reference).", "External use only (demo reference)."),
    ("AscorBoost", "Ascorbic Acid", "500 mg", "Injection", "Vitamin", "Store between 2°C and 8°C (protected from light).", "Demo record: Parenteral Vitamin C solution.", "History of oxalate kidney stones (demo reference).", "Cold chain product — verify seal (demo reference)."),
]


def _parse_iso_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def seed_cdsco_alerts(db: Session) -> dict[str, int]:
    """Import real extracted CDSCO alerts from processed JSON (idempotent)."""
    if not CDSCO_PROCESSED_JSON.exists():
        return {"imported": 0, "approved": 0, "staged": 0}
    raw_rows = json.loads(CDSCO_PROCESSED_JSON.read_text(encoding="utf-8"))
    admin = db.execute(select(User).where(User.email == "admin@meditrace.demo")).scalar_one_or_none()
    existing_uids = set(db.execute(select(CdscoAlert.record_uid)).scalars().all())

    imported = 0
    approved = 0
    staged = 0
    # Leave the latest 12 rows staged for admin human-review demonstration (except the June 2025 spurious demo rows!)
    staged_candidates = set()
    for idx, r in enumerate(raw_rows):
        if r.get("reporting_month") == "2025-04" and len(staged_candidates) < 12:
            staged_candidates.add(r["record_uid"])

    for r in raw_rows:
        uid = r["record_uid"]
        if uid in existing_uids:
            continue
        is_staged = uid in staged_candidates
        pub_status = "staged" if is_staged else "approved"
        alert = CdscoAlert(
            record_uid=uid,
            product_name_original=r["product_name_original"],
            product_name_norm=r["product_name_norm"],
            manufacturer_original=r.get("manufacturer_original"),
            manufacturer_norm=r.get("manufacturer_norm"),
            batch_number_original=r["batch_number_original"],
            batch_number_norm=r["batch_number_norm"],
            manufacture_date_raw=r.get("manufacture_date_raw"),
            manufacture_date=_parse_iso_date(r.get("manufacture_date")),
            expiry_date_raw=r.get("expiry_date_raw"),
            expiry_date=_parse_iso_date(r.get("expiry_date")),
            alert_type=r.get("alert_type", "NSQ_CENTRAL"),
            reason_for_failure=r.get("reason_for_failure"),
            reported_by=r.get("reported_by"),
            state_or_lab=r.get("state_or_lab"),
            firm_reply=r.get("firm_reply"),
            remarks=r.get("remarks"),
            reporting_month=r.get("reporting_month", "2025-06"),
            reporting_label=r.get("reporting_label"),
            source_file=r["source_file"],
            source_page=r.get("source_page"),
            source_url=r.get("source_url"),
            source_kind=r.get("source_kind", "official_cdsco_pdf"),
            is_revised=bool(r.get("is_revised")),
            is_duplicate=bool(r.get("is_duplicate")),
            revision_note=r.get("revision_note"),
            publication_status=pub_status,
            approved_by=admin.id if (admin and pub_status == "approved") else None,
            approved_at=datetime.now(timezone.utc) if pub_status == "approved" else None,
            version=1,
        )
        db.add(alert)
        imported += 1
        if pub_status == "approved":
            approved += 1
        else:
            staged += 1

    db.flush()

    # Create DatasetVersion record
    ver_exists = db.execute(select(DatasetVersion).where(DatasetVersion.version_tag == "2025.06-r1")).scalar_one_or_none()
    if not ver_exists:
        months = sorted({r.get("reporting_month", "") for r in raw_rows if r.get("reporting_month")})
        digest = sha256_hex(json.dumps(sorted(existing_uids | {r["record_uid"] for r in raw_rows})))
        db.add(DatasetVersion(
            version_tag="2025.06-r1",
            description="Extracted CDSCO NSQ & Spurious alert PDFs (Nov 2024 – Jun 2025)",
            alert_count=len(raw_rows),
            coverage_from=months[0] if months else "2024-11",
            coverage_to=months[-1] if months else "2025-06",
            checksum_sha256=digest,
        ))
    db.commit()
    return {"imported": imported, "approved": approved, "staged": staged}


def ensure_roles(db: Session) -> None:
    """Create the small RBAC role catalog without creating demo accounts or data."""
    existing = set(db.execute(select(Role.code)).scalars().all())
    for code, display, desc, perms in ROLE_DEFS:
        if code not in existing:
            db.add(Role(code=code, display_name=display, description=desc, permissions=perms))
    db.commit()


def seed_database(db: Session) -> dict[str, int]:
    """Seed the entire MediTrace database if empty (idempotent)."""
    existing_roles = db.execute(select(func.count(Role.id))).scalar_one()
    if existing_roles > 0:
        # Ensure CDSCO alerts are seeded even if DB was initialized before extraction
        if db.execute(select(func.count(CdscoAlert.id))).scalar_one() == 0:
            return seed_cdsco_alerts(db)
        return {"already_seeded": 1}

    rng = random.Random(2027)
    demo_pw = hash_password("demo123")

    # 1. Roles
    roles: dict[str, Role] = {}
    for code, display, desc, perms in ROLE_DEFS:
        role = Role(code=code, display_name=display, description=desc, permissions=perms)
        db.add(role)
        roles[code] = role
    db.flush()

    # 2. Primary demo users (one per role) + extra partner users
    users_seed = [
        ("consumer@meditrace.demo", "Aarav Mehta", "consumer", "+91-98201-10001", "en"),
        ("retailer@meditrace.demo", "Priya Deshmukh (CarePoint Pharmacy)", "retailer", "+91-98201-10002", "en"),
        ("wholesaler@meditrace.demo", "Rohan Kulkarni (HealthBridge Hub)", "wholesaler", "+91-98201-10003", "en"),
        ("manufacturer@meditrace.demo", "Dr. Meera Iyer (Northstar Remedies)", "manufacturer", "+91-98201-10004", "en"),
        ("admin@meditrace.demo", "Vikram Nair (Super Admin)", "admin", "+91-98201-10005", "en"),
        ("mfr2@meditrace.demo", "Sonia Kapoor (Asterion Labs)", "manufacturer", "+91-98201-10006", "en"),
        ("mfr3@meditrace.demo", "Kabir Sharma (Sapphire Therapeutics)", "manufacturer", "+91-98201-10007", "en"),
        ("ret2@meditrace.demo", "Neha Joshi (MediMart Central)", "retailer", "+91-98201-10008", "hi"),
        ("wh2@meditrace.demo", "Arjun Verma (Deccan Logistics)", "wholesaler", "+91-98201-10009", "mr"),
    ]
    users: dict[str, User] = {}
    for email, name, rcode, phone, lang in users_seed:
        u = User(
            role_id=roles[rcode].id,
            email=email,
            password_hash=demo_pw,
            full_name=name,
            phone=phone,
            preferred_language=lang,
            status="active",
            is_demo=True,
        )
        db.add(u)
        users[email] = u
    db.flush()

    admin_user = users["admin@meditrace.demo"]

    # 3. 3 Fictional Manufacturers
    mfr_specs = [
        ("Northstar Remedies Pvt. Ltd. [DEMO]", "DEMO-MFR-001", "MH/25/DEMO/0101", "Mumbai", "Maharashtra", "verified", users["manufacturer@meditrace.demo"].id),
        ("Asterion Labs India [DEMO]", "DEMO-MFR-002", "GJ/25/DEMO/0204", "Ahmedabad", "Gujarat", "verified", users["mfr2@meditrace.demo"].id),
        ("Sapphire Therapeutics [DEMO]", "DEMO-MFR-003", "HP/25/DEMO/0309", "Baddi", "Himachal Pradesh", "pending", users["mfr3@meditrace.demo"].id),
    ]
    manufacturers: list[Manufacturer] = []
    for legal, reg, lic, city, state, vstat, uid in mfr_specs:
        m = Manufacturer(
            user_id=uid,
            legal_name=legal,
            registration_no=reg,
            license_no=lic,
            city=city,
            state=state,
            verification_status=vstat,
            verified_by=admin_user.id if vstat == "verified" else None,
            verified_at=datetime.now(timezone.utc) if vstat == "verified" else None,
            is_demo=True,
        )
        db.add(m)
        manufacturers.append(m)
    db.flush()

    # 4. 5 Fictional Retailers
    ret_specs = [
        ("CarePoint Pharmacy [DEMO]", "DEMO-RET-001", "Pune", "Maharashtra", "411004", users["retailer@meditrace.demo"].id),
        ("MediMart Central [DEMO]", "DEMO-RET-002", "Mumbai", "Maharashtra", "400056", users["ret2@meditrace.demo"].id),
        ("Sahyadri Medicals [DEMO]", "DEMO-RET-003", "Nashik", "Maharashtra", "422001", None),
        ("JanSeva Chemist [DEMO]", "DEMO-RET-004", "Nagpur", "Maharashtra", "440010", None),
        ("RuralCare Health Post [DEMO]", "DEMO-RET-005", "Satara", "Maharashtra", "415001", None),
    ]
    retailers: list[Retailer] = []
    for legal, lic, city, state, pin, uid in ret_specs:
        r = Retailer(
            user_id=uid,
            legal_name=legal,
            license_no=lic,
            contact_phone=f"+91-22-4000-{len(retailers)+10:02d}00",
            address_line=f"{len(retailers)+12} MG Road, {city}",
            city=city,
            state=state,
            postal_code=pin,
            is_demo=True,
        )
        db.add(r)
        retailers.append(r)
    db.flush()

    # 5. 3 Fictional Wholesalers
    wh_specs = [
        ("HealthBridge Distribution Hub [DEMO]", "DEMO-WH-001", "WH-MUM-01", "Mumbai", "Maharashtra", users["wholesaler@meditrace.demo"].id),
        ("Deccan Pharma Logistics [DEMO]", "DEMO-WH-002", "WH-PUN-02", "Pune", "Maharashtra", users["wh2@meditrace.demo"].id),
        ("Konkan ColdChain Supply [DEMO]", "DEMO-WH-003", "WH-THN-03", "Thane", "Maharashtra", None),
    ]
    wholesalers: list[Wholesaler] = []
    for legal, lic, code, city, state, uid in wh_specs:
        w = Wholesaler(
            user_id=uid,
            legal_name=legal,
            license_no=lic,
            warehouse_code=code,
            contact_phone=f"+91-22-5100-{len(wholesalers)+10:02d}00",
            address_line=f"Plot {len(wholesalers)+4}, MIDC Logistics Park, {city}",
            city=city,
            state=state,
            is_demo=True,
        )
        db.add(w)
        wholesalers.append(w)
    db.flush()

    # 6. 30 Medicines sourced directly from extracted CDSCO dataset
    cdsco_rows = []
    if CDSCO_PROCESSED_JSON.exists():
        cdsco_rows = json.loads(CDSCO_PROCESSED_JSON.read_text(encoding="utf-8"))

    medicines: list[Medicine] = []
    seen_med_names: set[str] = set()
    for r in cdsco_rows:
        pname = r.get("product_name_original", "").strip()
        if not pname or pname.lower() in seen_med_names:
            continue
        seen_med_names.add(pname.lower())
        idx = len(medicines)
        mfr = manufacturers[idx % len(manufacturers)]
        med = Medicine(
            manufacturer_id=mfr.id,
            product_code=f"CDSCO-{idx+1:03d}",
            name=pname[:180],
            generic_name=pname[:180],
            strength="As per CDSCO label",
            dosage_form="Tablet / Injection",
            category=r.get("alert_type", "NSQ_CENTRAL"),
            storage_instructions="Store as directed on official pack label.",
            official_info_summary=f"CDSCO {r.get('alert_type', 'NSQ')} record ({r.get('reporting_label', '')}) — {r.get('source_file', '')} p.{r.get('source_page', '')}.",
            contraindications="Consult physician / pharmacist.",
            warnings=r.get("reason_for_failure") or "Check CDSCO alert status before dispensing.",
            gtin=f"089012345{idx+1:04d}0",
            status="active",
            is_demo=False,
        )
        db.add(med)
        medicines.append(med)
        if len(medicines) >= 30:
            break
    db.flush()

    # 7. 100 Batches sourced directly from extracted CDSCO dataset
    today = date.today()
    batches: list[Batch] = []
    med_by_name = {m.name.lower(): m for m in medicines}
    seen_batch_keys: set[tuple[int, str]] = set()
    for r in cdsco_rows:
        if len(batches) >= 100:
            break
        pname = r.get("product_name_original", "").strip().lower()
        med = med_by_name.get(pname) or medicines[len(batches) % len(medicines)]
        bnum = r.get("batch_number_original", "").strip()
        if not bnum or (med.id, bnum) in seen_batch_keys:
            continue
        seen_batch_keys.add((med.id, bnum))
        mfg = _parse_iso_date(r.get("manufacture_date")) or (today - timedelta(days=180))
        exp = _parse_iso_date(r.get("expiry_date")) or (today + timedelta(days=365))
        if exp < mfg:
            mfg = exp - timedelta(days=365)
        bstatus = "expired" if exp < today else "active"
        batch = Batch(
            medicine_id=med.id,
            batch_number=bnum,
            batch_number_norm=normalize_batch_ocr(bnum),
            manufacture_date=mfg,
            expiry_date=exp,
            quantity_manufactured=rng.randint(500, 5000),
            status=bstatus,
            source_record_ref=f"{r.get('source_file', '')} p.{r.get('source_page', '')}",
            is_demo=False,
        )
        db.add(batch)
        batches.append(batch)
    db.flush()

    # 8. 300 Unique Ed25519-signed Packages (3 per batch)
    packages: list[Package] = []
    for idx, batch in enumerate(batches):
        med = next(m for m in medicines if m.id == batch.medicine_id)
        mfr = next(mf for mf in manufacturers if mf.id == med.manufacturer_id)
        for j in range(1, 4):
            serial = f"PKG-{batch.batch_number}-{j:02d}"
            payload = {
                "product_code": med.product_code,
                "product_name": med.name,
                "strength": med.strength,
                "manufacturer": mfr.legal_name,
                "batch_number": batch.batch_number,
                "serial_number": serial,
                "manufacture_date": batch.manufacture_date.isoformat(),
                "expiry_date": batch.expiry_date.isoformat(),
                "demo": True,
            }
            qr_raw, id_hash, sig_b64, key_id = sign_package_payload(payload)
            pkg = Package(
                batch_id=batch.id,
                serial_number=serial,
                identifier_hash=id_hash,
                signature_key_id=key_id,
                signature_b64=sig_b64,
                qr_payload=qr_raw,
                status="recalled" if batch.status == "recalled" else "issued",
            )
            db.add(pkg)
            packages.append(pkg)
    db.flush()

    # 9. Quality reports with SHA-256 digests
    for idx, batch in enumerate(batches[:25]):
        med = next(m for m in medicines if m.id == batch.medicine_id)
        content_stub = f"DEMO-COA|{batch.batch_number}|{med.name}|{batch.expiry_date.isoformat()}"
        db.add(QualityReport(
            batch_id=batch.id,
            report_type="lab_test" if idx % 3 != 0 else "certificate",
            title=f"Certificate of Analysis — {med.name} ({batch.batch_number})",
            file_name=f"COA_{batch.batch_number}_demo.pdf",
            sha256_hash=sha256_hex(content_stub),
            issued_by="Demo QA Laboratory (NABL Placeholder)",
            report_date=batch.manufacture_date + timedelta(days=5),
            test_result="fail" if batch.status == "recalled" else "pass",
            summary="Fictional demo analytical report verifying assay, dissolution, and description parameters."
            if batch.status != "recalled"
            else "Fictional demo failure: assay below specification; batch placed on recall.",
            review_status="approved",
            reviewed_by=admin_user.id,
        ))

    # 10. Retailer Inventory, Purchases, Sales & Quarantine Logs
    primary_retailer = retailers[0]
    inventory_rows: list[Inventory] = []
    for i, batch in enumerate(batches[:28]):
        ret = primary_retailer if i < 18 else retailers[i % len(retailers)]
        qty = rng.randint(4, 14) if i in (5, 9, 13) else rng.randint(25, 160)
        qstatus = "held" if batch.status == "recalled" else "clear"
        inv = Inventory(
            retailer_id=ret.id,
            batch_id=batch.id,
            quantity_on_hand=qty,
            reorder_level=15,
            unit_price=Decimal(str(rng.choice([45, 65, 89, 120, 145, 210, 320]) + 0.00)),
            quarantine_status=qstatus,
            shelf_location=f"A{(i % 5) + 1}-R{(i % 4) + 1}",
        )
        db.add(inv)
        inventory_rows.append(inv)
    db.flush()

    for i, inv in enumerate(inventory_rows[:12]):
        wh = wholesalers[i % len(wholesalers)]
        p_qty = inv.quantity_on_hand + 20
        db.add(Purchase(
            retailer_id=inv.retailer_id,
            wholesaler_id=wh.id,
            batch_id=inv.batch_id,
            invoice_no=f"PO-2026-{1001 + i}",
            quantity=p_qty,
            total_amount=Decimal(str(p_qty)) * (inv.unit_price or Decimal("100.00")),
            status="received",
            purchased_at=datetime.now(timezone.utc) - timedelta(days=rng.randint(5, 60)),
        ))
        s_qty = rng.randint(2, 12)
        db.add(Sale(
            retailer_id=inv.retailer_id,
            batch_id=inv.batch_id,
            invoice_no=f"INV-2026-{5001 + i}",
            quantity=s_qty,
            unit_price=inv.unit_price or Decimal("100.00"),
            total_amount=Decimal(str(s_qty)) * (inv.unit_price or Decimal("100.00")),
            status="completed",
            sold_at=datetime.now(timezone.utc) - timedelta(days=rng.randint(0, 20)),
        ))

    # Quarantine log for recalled batch
    recalled_inv = next((inv for inv in inventory_rows if inv.quarantine_status == "held"), None)
    if recalled_inv:
        db.add(QuarantineLog(
            inventory_id=recalled_inv.id,
            batch_id=recalled_inv.batch_id,
            retailer_id=recalled_inv.retailer_id,
            action="hold",
            quantity=recalled_inv.quantity_on_hand,
            reason="Manufacturer demo recall alert triggered quarantine hold.",
            actor_user_id=users["retailer@meditrace.demo"].id,
        ))

    # 11. Shipments, Shipment Events (manual + simulated_rfid), RFID Tags
    primary_wh = wholesalers[0]
    ship_specs = [
        ("SHP-2026-001", primary_wh, retailers[0], batches[0], "outgoing", 24, 24, 240, 240, "intact", "in_transit", "Mumbai Hub", "CarePoint Pharmacy, Pune"),
        ("SHP-2026-002", primary_wh, retailers[1], batches[1], "outgoing", 18, 17, 180, 168, "broken", "exception", "Mumbai Hub", "MediMart Central, Mumbai"),
        ("SHP-2026-003", primary_wh, retailers[2], batches[3], "outgoing", 30, 30, 300, 300, "intact", "delivered", "Mumbai Hub", "Sahyadri Medicals, Nashik"),
        ("SHP-2026-004", primary_wh, retailers[0], batches[4], "incoming", 40, 40, 400, 400, "intact", "in_transit", "Northstar Plant, Mumbai", "WH-MUM-01"),
        ("SHP-2026-005", wholesalers[1], retailers[3], batches[5], "outgoing", 15, 15, 150, 150, "intact", "delivered", "Pune Hub", "JanSeva Chemist, Nagpur"),
        ("SHP-2026-006", wholesalers[1], retailers[4], batches[6], "outgoing", 12, None, 120, None, "intact", "created", "Pune Hub", "RuralCare Health Post, Satara"),
    ]
    shipments: list[Shipment] = []
    for code, wh, ret, batch, direction, c_exp, c_rec, q_exp, q_rec, seal_st, st, orig, dest in ship_specs:
        disc = q_rec is not None and q_rec != q_exp
        shp = Shipment(
            shipment_code=code,
            from_wholesaler_id=wh.id,
            to_retailer_id=ret.id,
            batch_id=batch.id,
            direction=direction,
            cartons_expected=c_exp,
            cartons_received=c_rec,
            quantity_expected=q_exp,
            quantity_received=q_rec,
            discrepancy_flagged=disc,
            seal_code=f"SEAL-{code[-3:]}-DEMO",
            seal_status=seal_st,
            status=st,
            origin_text=orig,
            destination_text=dest,
            notes="Simulated quantity discrepancy for demo review." if disc else "Standard cold-chain / dry distribution manifest [DEMO].",
            departed_at=datetime.now(timezone.utc) - timedelta(days=rng.randint(1, 7)),
            delivered_at=datetime.now(timezone.utc) - timedelta(hours=6) if st == "delivered" else None,
        )
        db.add(shp)
        shipments.append(shp)
    db.flush()

    for shp in shipments:
        ev_payload = f"{shp.shipment_code}|dispatched|{shp.origin_text}"
        db.add(ShipmentEvent(
            shipment_id=shp.id,
            event_type="dispatched",
            actor_user_id=users["wholesaler@meditrace.demo"].id,
            location_text=shp.origin_text,
            quantity_observed=shp.quantity_expected,
            seal_status="intact",
            source="manual",
            notes="Manifest signed and dispatched.",
            payload_sha256=sha256_hex(ev_payload),
            event_at=shp.departed_at or datetime.now(timezone.utc),
        ))
        rfid_payload = f"{shp.shipment_code}|rfid_scan|simulated"
        db.add(ShipmentEvent(
            shipment_id=shp.id,
            event_type="rfid_scan",
            actor_user_id=users["wholesaler@meditrace.demo"].id,
            location_text=f"Portal Gate ({shp.origin_text})",
            quantity_observed=shp.quantity_received or shp.quantity_expected,
            seal_status=shp.seal_status,
            source="simulated_rfid",
            notes="SIMULATED RFID gate read — no physical RFID hardware connected.",
            payload_sha256=sha256_hex(rfid_payload),
            event_at=datetime.now(timezone.utc) - timedelta(hours=rng.randint(2, 24)),
        ))

    for idx in range(10):
        pkg = packages[idx * 3]
        db.add(RfidTag(
            package_id=pkg.id,
            batch_id=pkg.batch_id,
            tag_label=f"MT-RFID-SIM-{idx+1:03d}",
            tag_uid_hash=sha256_hex(f"SIM-UID-{pkg.serial_number}"),
            carton_code=f"CTN-{idx+1:03d}",
            status="active",
            is_simulated=True,
            last_location="WH-MUM-01 Gate A",
            last_seen_at=datetime.now(timezone.utc) - timedelta(hours=idx + 1),
        ))

    # 12. Recall & Complaints
    db.add(Recall(
        recall_code="RCL-DEMO-2026-01",
        manufacturer_id=manufacturers[0].id,
        batch_id=batches[2].id,
        reason="Fictional demo recall: routine stability test indicated assay drift below target specification.",
        severity="critical",
        status="active",
        action_required="Stop dispensing immediately, segregate stock in quarantine area, and log return shipment.",
        created_by=users["manufacturer@meditrace.demo"].id,
    ))

    complaint_specs = [
        ("CMP-2026-001", "Cefarin", "CF25071", "packaging_defect", "low", "Outer carton corner slightly crushed during transit; inner blister intact [DEMO].", "investigating"),
        ("CMP-2026-002", "Pantogard", "PG25019-RCL", "suspected_quality", "critical", "Tablet discoloration noticed on strip inspection [DEMO].", "triage"),
        ("CMP-2026-003", "Pyrocalm", "PY25042-SOON", "label_issue", "medium", "Batch number dot-matrix print appears partially smudged [DEMO].", "received"),
        ("CMP-2026-004", "Amoxcure", "MT040004", "seal_broken", "high", "Tamper-evident sticker on bottle cap was partially lifted [DEMO].", "resolved"),
    ]
    for code, prod, bnum, cat, sev, desc, st in complaint_specs:
        db.add(Complaint(
            complaint_code=code,
            reporter_user_id=users["consumer@meditrace.demo"].id,
            manufacturer_id=manufacturers[0].id,
            product_name=prod,
            batch_number=bnum,
            category=cat,
            severity=sev,
            description=desc,
            status=st,
            resolved_at=datetime.now(timezone.utc) - timedelta(days=1) if st == "resolved" else None,
        ))

    # 13. Notifications
    notif_specs = [
        (users["consumer@meditrace.demo"].id, "recall", "warning", "Demo Recall Active", "Batch PG25019-RCL is flagged in manufacturer recall RCL-DEMO-2026-01."),
        (users["retailer@meditrace.demo"].id, "low_stock", "warning", "Low Stock Alert", "3 batches in CarePoint Pharmacy are below reorder threshold."),
        (users["retailer@meditrace.demo"].id, "expiry", "critical", "Batch Expiring Soon", "Pyrocalm batch PY25042-SOON expires within 45 days."),
        (users["wholesaler@meditrace.demo"].id, "suspicious", "critical", "Shipment Discrepancy", "SHP-2026-002 reported 168/180 units with broken tamper seal."),
        (users["manufacturer@meditrace.demo"].id, "complaint", "warning", "New Quality Complaint", "CMP-2026-002 (critical) awaits investigation update."),
        (users["admin@meditrace.demo"].id, "system", "info", "CDSCO Staged Alerts Ready", "12 extracted alert rows are awaiting administrator review and publication."),
    ]
    for uid, kind, sev, title, body in notif_specs:
        db.add(Notification(user_id=uid, kind=kind, severity=sev, title=title, body=body))

    # 14. Seed initial scan history
    for i, b in enumerate((batches[0], batches[1], batches[2])):
        med = next(m for m in medicines if m.id == b.medicine_id)
        db.add(ScanHistory(
            user_id=users["consumer@meditrace.demo"].id,
            batch_id=b.id,
            batch_number_input=b.batch_number,
            product_name_input=med.name,
            input_method="qr" if i == 0 else "manual",
            manufacturer_status="MANUFACTURER RECORD VERIFIED" if i == 0 else "EXPIRED" if i == 1 else "SUSPICIOUS PACKAGE",
            alert_status="NOT LISTED",
            expiry_status="valid" if i == 0 else "expired" if i == 1 else "valid",
            latency_ms=4.2 + i,
            result_snapshot={"product_name": med.name, "batch_number": b.batch_number, "demo": True},
        ))

    # 15. Initial tamper-evident audit logs
    write_audit_log(db, action="SYSTEM_INITIALIZED", resource_type="database", resource_id="meditrace", actor=admin_user, details={"note": "Seeded demo dataset with Ed25519 keys"})
    write_audit_log(db, action="MANUFACTURER_VERIFIED", resource_type="manufacturer", resource_id=manufacturers[0].id, actor=admin_user, details={"legal_name": manufacturers[0].legal_name})
    write_audit_log(db, action="RECALL_ISSUED", resource_type="recall", resource_id="RCL-DEMO-2026-01", actor=users["manufacturer@meditrace.demo"], details={"batch_number": batches[2].batch_number})

    db.commit()

    # 16. Real CDSCO extracted alerts
    cdsco_stats = seed_cdsco_alerts(db)

    return {
        "roles": len(roles),
        "users": len(users),
        "manufacturers": len(manufacturers),
        "retailers": len(retailers),
        "wholesalers": len(wholesalers),
        "medicines": len(medicines),
        "batches": len(batches),
        "packages": len(packages),
        **cdsco_stats,
    }
