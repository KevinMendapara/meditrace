"""
MediTrace CDSCO NSQ & Spurious Drug Alert PDF Extraction Pipeline.

Extracts structured tabular alert data from supplied CDSCO PDF reports using
pdfplumber and pandas. Handles:
  - Multiline cells and wrapped batch codes (preserving raw text + leading zeros)
  - Carried-forward table headers across pages that omit repeated headers
  - Multiple report layouts (Central NSQ, State NSQ, Spurious, Revised alerts)
  - Mixed date formats (MM/YYYY, Mon-YY, Mon-YYYY, DD-MM-YYYY, etc.)
  - Duplicate PDF files (via SHA-256 hash) and duplicate / revised alert rows
  - Exports structured CSV, JSON, and standalone SQLite dataset

Never fabricates official records. Records default to human-review metadata
preserving original source filename, page number, reporting month, and link.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

import pandas as pd
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
PDF_DIR = ROOT / "datasets" / "cdsco"
OUT_DIR = ROOT / "datasets" / "processed"
STAGING_DIR = ROOT / "datasets" / "review_staging"

MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

HEADER_HINTS = (
    "product", "drug", "batch", "manufacturer", "manufactured", "name",
    "reason", "failure", "result", "nsq", "expiry", "manufactur", "drawn",
    "sr", "sl", "s.no", "s no", "sno", "remarks", "reply", "reported",
)

CDSCO_PORTAL_BASE = "https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadAlertsFiles/"


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def clean_whitespace(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def clean_batch_raw(value: Any) -> str:
    """Keep original batch characters, collapsing line breaks carefully."""
    raw = str(value or "").strip()
    if not raw:
        return ""
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    if len(lines) == 1:
        return lines[0]
    # Join wrapped alphanumeric batch tokens (e.g. "DXT2024120\n40" -> "DXT202412040")
    joined = lines[0]
    for nxt in lines[1:]:
        if joined.endswith("-") or nxt.startswith("-"):
            joined += nxt
        elif re.match(r"^[A-Za-z0-9/]+$", joined[-1:]) and re.match(r"^[A-Za-z0-9/]+$", nxt[:1]):
            if len(nxt) <= 4 and re.match(r"^[0-9A-Za-z]+$", nxt):
                joined += nxt
            else:
                joined += " " + nxt
        else:
            joined += " " + nxt
    return re.sub(r"\s+", " ", joined).strip()


def normalize_ocr_token(value: str | None) -> str:
    """Normalize text for lookup while keeping original batch intact separately."""
    cleaned = re.sub(r"[^A-Z0-9]", "", str(value or "").upper())
    return cleaned.translate(str.maketrans({"O": "0", "I": "1", "S": "5", "L": "1"}))


def normalize_text(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()


def parse_cdsco_date(value: str | None, is_expiry: bool = False) -> str | None:
    """Parse mixed CDSCO date strings into ISO YYYY-MM-DD (or None if unreadable)."""
    if not value:
        return None
    s = str(value).strip()
    # Join hyphen-wrapped years like "11-09-\n2026"
    s = re.sub(r"-\s*\n\s*", "-", s)
    s = re.sub(r"/\s*\n\s*", "/", s)
    s = re.sub(r"\s+", " ", s).strip()
    if not s or s.lower() in {"-", "na", "n/a", "nil", "not mentioned", "under investigation", "—"}:
        return None

    # DD-MM-YYYY or DD/MM/YYYY
    m = re.match(r"^(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|19\d{2})$", s)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if mo > 12 and d <= 12:
            d, mo = mo, d
        try:
            return datetime(y, mo, d).strftime("%Y-%m-%d")
        except ValueError:
            pass

    # MM/YYYY or MM-YYYY or M/YY
    m = re.match(r"^(\d{1,2})[-/.](\d{2,4})$", s)
    if m:
        mo, y = int(m.group(1)), int(m.group(2))
        if y < 100:
            y += 2000
        if 1 <= mo <= 12:
            day = 28 if is_expiry else 1
            return f"{y:04d}-{mo:02d}-{day:02d}"

    # Mon-YY, Mon-YYYY, Month YYYY, Mon/YY
    m = re.match(r"^([A-Za-z]{3,9})[\s\-/.',]*(\d{2,4})$", s)
    if m:
        mon_str = m.group(1).lower()
        y = int(m.group(2))
        if y < 100:
            y += 2000
        mo = MONTH_MAP.get(mon_str) or MONTH_MAP.get(mon_str[:3])
        if mo:
            day = 28 if is_expiry else 1
            return f"{y:04d}-{mo:02d}-{day:02d}"

    # YYYY-MM-DD
    m = re.match(r"^(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})$", s)
    if m:
        try:
            return datetime(int(m.group(1)), int(m.group(2)), int(m.group(3))).strftime("%Y-%m-%d")
        except ValueError:
            pass

    return None


def infer_metadata_from_filename(name: str) -> dict[str, Any]:
    stem = name.replace("_", " ").replace("-", " ").replace(".", " ")
    lower = stem.lower()

    if "revise" in lower:
        alert_type = "REVISED_ALERT"
        is_revised = True
    elif "spurious" in lower:
        alert_type = "SPURIOUS"
        is_revised = False
    elif "state" in lower or "stnsq" in lower or "stat" in lower:
        alert_type = "NSQ_STATE"
        is_revised = False
    elif "mdmar" in lower:
        alert_type = "NSQ_CENTRAL"
        is_revised = False
    else:
        alert_type = "NSQ_CENTRAL"
        is_revised = False

    # Detect month & year
    month_num = None
    month_label = "Unknown"
    for tok, num in sorted(MONTH_MAP.items(), key=lambda x: -len(x[0])):
        if re.search(rf"(?<![a-z]){tok}(?![a-z])", lower) or tok in lower:
            if len(tok) >= 3:
                month_num = num
                month_label = datetime(2025, num, 1).strftime("%B")
                break
    year_m = re.search(r"(20\d{2})", lower)
    if year_m:
        year = int(year_m.group(1))
    elif re.search(r"25\b", lower) or "25" in Path(name).stem.lower():
        year = 2025
    elif re.search(r"24\b", lower):
        year = 2024
    else:
        year = 2025

    reporting_month = f"{year:04d}-{month_num:02d}" if month_num else f"{year:04d}-00"
    reporting_label = f"{month_label} {year}" if month_num else f"Unknown {year}"

    return {
        "alert_type": alert_type,
        "is_revised": is_revised,
        "reporting_month": reporting_month,
        "reporting_label": reporting_label,
    }


def header_score(row: list[str]) -> int:
    text = " ".join(clean_whitespace(c).lower() for c in row)
    return sum(1 for hint in HEADER_HINTS if hint in text)


def canonical_col(header: str) -> str:
    h = re.sub(r"[^a-z0-9]+", " ", header.lower()).strip()
    if any(k in h for k in ("s no", "sr no", "sl no", "sno", "serial")) or h in {"sr", "sl", "no"}:
        return "serial_no"
    if "batch" in h or "lot" in h:
        return "batch_number"
    if "expiry" in h or "exp" in h:
        return "expiry_date"
    if "manufactured by" in h or "manufacturer" in h or h == "firm":
        return "manufacturer"
    if "manufa" in h and ("date" in h or "uring" in h or "ure" in h):
        return "manufacture_date"
    if "name" in h or "product" in h or "drug" in h:
        return "product_name"
    if "reason" in h or "nsq result" in h or "failure" in h or "result" in h or "test" in h:
        return "reason_for_failure"
    if "reported by" in h or "laboratory" in h or "drawn by" in h or "state" in h:
        return "reported_by"
    if "reply" in h:
        return "firm_reply"
    if "remark" in h:
        return "remarks"
    return re.sub(r"[^a-z0-9]+", "_", h).strip("_") or "extra"


def is_likely_header_row(row: list[str]) -> bool:
    first = clean_whitespace(row[0]).lower().rstrip(".") if row else ""
    if first.isdigit():
        return False
    return header_score(row) >= 3


def extract_pdf(pdf_path: Path, seen_hashes: set[str]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    sha = file_sha256(pdf_path)
    meta = infer_metadata_from_filename(pdf_path.name)
    stats = {
        "file": pdf_path.name,
        "sha256": sha,
        "duplicate_file": sha in seen_hashes,
        "pages": 0,
        "records": 0,
        "alert_type": meta["alert_type"],
        "reporting_month": meta["reporting_month"],
        "reporting_label": meta["reporting_label"],
    }
    if sha in seen_hashes:
        return [], stats
    seen_hashes.add(sha)

    records: list[dict[str, Any]] = []
    current_headers: list[str] | None = None

    with pdfplumber.open(pdf_path) as pdf:
        stats["pages"] = len(pdf.pages)
        # Check first page title to refine alert type / reporting month
        first_text = (pdf.pages[0].extract_text() or "")[:600]
        if "spurious" in first_text.lower() and meta["alert_type"] != "REVISED_ALERT":
            meta["alert_type"] = "SPURIOUS"
        elif "state laboratories" in first_text.lower() or "state lab" in first_text.lower():
            meta["alert_type"] = "NSQ_STATE"
        elif "central laboratories" in first_text.lower() or "cdsco/central" in first_text.lower():
            meta["alert_type"] = "NSQ_CENTRAL"
        stats["alert_type"] = meta["alert_type"]

        # Check title for exact month/year if filename was abbreviated (e.g. Stat2025.pdf, mdmar25.pdf)
        title_m = re.search(
            r"MONTH\s+OF\s+([A-Za-z]+)[\s\-–,]+(20\d{2})",
            first_text,
            re.IGNORECASE,
        )
        if title_m and not meta["is_revised"]:
            mon = MONTH_MAP.get(title_m.group(1).lower()) or MONTH_MAP.get(title_m.group(1).lower()[:3])
            yr = int(title_m.group(2))
            if mon:
                meta["reporting_month"] = f"{yr:04d}-{mon:02d}"
                meta["reporting_label"] = f"{datetime(yr, mon, 1).strftime('%B')} {yr}"
                stats["reporting_month"] = meta["reporting_month"]
                stats["reporting_label"] = meta["reporting_label"]

        for page_no, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables() or []
            if not tables:
                continue
            for table in tables:
                raw_rows = [[str(c or "") for c in row] for row in table if row]
                raw_rows = [r for r in raw_rows if any(clean_whitespace(c) for c in r)]
                if not raw_rows:
                    continue

                # Find header row within top 3 rows
                data_start = 0
                best_i = max(range(min(len(raw_rows), 3)), key=lambda i: header_score(raw_rows[i]))
                if is_likely_header_row(raw_rows[best_i]):
                    current_headers = [canonical_col(clean_whitespace(c)) for c in raw_rows[best_i]]
                    data_start = best_i + 1
                elif current_headers is None:
                    # Fallback positional mapping for known 8-column or 10-column CDSCO layout
                    ncols = len(raw_rows[0])
                    if ncols == 8:
                        current_headers = [
                            "serial_no", "product_name", "batch_number",
                            "manufacture_date", "expiry_date", "manufacturer",
                            "reason_for_failure", "reported_by",
                        ]
                    elif ncols >= 9:
                        current_headers = [
                            "serial_no", "product_name", "batch_number",
                            "manufacture_date", "expiry_date", "manufacturer",
                            "reason_for_failure", "reported_by", "firm_reply", "remarks",
                        ][:ncols]
                    else:
                        continue

                for r in raw_rows[data_start:]:
                    if is_likely_header_row(r):
                        current_headers = [canonical_col(clean_whitespace(c)) for c in r]
                        continue
                    # Handle slight column count drift on continuation pages
                    cols = current_headers
                    if len(r) != len(cols):
                        if len(r) == 8:
                            cols = [
                                "serial_no", "product_name", "batch_number",
                                "manufacture_date", "expiry_date", "manufacturer",
                                "reason_for_failure", "reported_by",
                            ]
                        elif len(r) == 10:
                            cols = [
                                "serial_no", "product_name", "batch_number",
                                "manufacture_date", "expiry_date", "manufacturer",
                                "reason_for_failure", "reported_by", "firm_reply", "remarks",
                            ]
                        else:
                            # Pad or trim
                            r = (r + [""] * len(cols))[: len(cols)]

                    row_map: dict[str, str] = {}
                    for idx, col in enumerate(cols):
                        if col in row_map and row_map[col]:
                            continue
                        row_map[col] = r[idx] if idx < len(r) else ""

                    product_raw = clean_whitespace(row_map.get("product_name", ""))
                    batch_raw_multiline = str(row_map.get("batch_number", "")).strip()
                    batch_clean = clean_batch_raw(batch_raw_multiline)

                    # Skip empty or spurious non-data rows
                    if not product_raw and not batch_clean:
                        continue
                    if len(product_raw) < 2 and len(batch_clean) < 2:
                        continue
                    if product_raw.lower().startswith("note:") or product_raw.lower().startswith("disclaimer"):
                        continue

                    serial_val = clean_whitespace(row_map.get("serial_no", "")).rstrip(".")
                    # Merge split continuation rows (e.g. merged cells in Spurious PDFs) into previous record
                    if not batch_clean and not serial_val.isdigit():
                        if records and records[-1]["source_file"] == pdf_path.name and records[-1]["source_page"] == page_no:
                            prev = records[-1]
                            if product_raw:
                                prev["product_name_original"] = clean_whitespace(f"{prev['product_name_original']} {product_raw}")
                                prev["product_name_norm"] = normalize_text(prev["product_name_original"])
                                prev["record_uid"] = "cdsco-" + hashlib.sha256(
                                    f"{prev['product_name_norm']}|{prev['batch_number_norm']}|{prev['reporting_month']}|{prev['alert_type']}".encode("utf-8")
                                ).hexdigest()[:16]
                            mfr_cont = clean_whitespace(row_map.get("manufacturer", ""))
                            if mfr_cont:
                                base_mfr = "" if prev["manufacturer_original"] == "Not specified" else prev["manufacturer_original"]
                                prev["manufacturer_original"] = clean_whitespace(f"{base_mfr} {mfr_cont}")
                                prev["manufacturer_norm"] = normalize_text(prev["manufacturer_original"])
                            reason_cont = clean_whitespace(row_map.get("reason_for_failure", ""))
                            if reason_cont:
                                prev["reason_for_failure"] = clean_whitespace(f"{prev['reason_for_failure'] or ''} {reason_cont}")
                        continue

                    # Ignore pure 'NIL' / empty batch strings unless genuinely named
                    if batch_clean.upper() in {"NIL", "N/A", "NA", "-"}:
                        continue

                    mfg_raw = clean_whitespace(row_map.get("manufacture_date", ""))
                    exp_raw = clean_whitespace(row_map.get("expiry_date", ""))
                    mfr_raw = clean_whitespace(row_map.get("manufacturer", ""))
                    reason_raw = clean_whitespace(row_map.get("reason_for_failure", ""))
                    reported_by = clean_whitespace(row_map.get("reported_by", ""))
                    remarks_raw = clean_whitespace(row_map.get("remarks", ""))
                    firm_reply = clean_whitespace(row_map.get("firm_reply", ""))

                    # Normalize batch keeping leading zeros intact
                    batch_norm = normalize_ocr_token(batch_clean)
                    if not batch_norm:
                        continue

                    rec_hash = hashlib.sha256(
                        f"{normalize_text(product_raw)}|{batch_norm}|{meta['reporting_month']}|{meta['alert_type']}".encode("utf-8")
                    ).hexdigest()[:16]

                    # Build clean state/lab inference
                    state_name = None
                    if reported_by:
                        if "cdl" in reported_by.lower() or "central" in reported_by.lower():
                            state_name = reported_by
                        else:
                            state_name = reported_by.replace("Drugs Inspector,", "").strip()

                    records.append({
                        "record_uid": f"cdsco-{rec_hash}",
                        "serial_no": clean_whitespace(row_map.get("serial_no", "")).rstrip("."),
                        "product_name_original": product_raw,
                        "product_name_norm": normalize_text(product_raw),
                        "batch_number_original": batch_clean,
                        "batch_number_raw_cell": batch_raw_multiline,
                        "batch_number_norm": batch_norm,
                        "manufacturer_original": mfr_raw or "Not specified",
                        "manufacturer_norm": normalize_text(mfr_raw),
                        "manufacture_date_raw": mfg_raw,
                        "manufacture_date": parse_cdsco_date(mfg_raw, is_expiry=False),
                        "expiry_date_raw": exp_raw,
                        "expiry_date": parse_cdsco_date(exp_raw, is_expiry=True),
                        "alert_type": meta["alert_type"],
                        "reason_for_failure": reason_raw or None,
                        "reported_by": reported_by or None,
                        "state_or_lab": state_name,
                        "firm_reply": firm_reply or None,
                        "remarks": remarks_raw or None,
                        "reporting_month": meta["reporting_month"],
                        "reporting_label": meta["reporting_label"],
                        "source_file": pdf_path.name,
                        "source_sha256": sha,
                        "source_page": page_no,
                        "source_url": CDSCO_PORTAL_BASE + pdf_path.name.replace(" ", "%20"),
                        "source_kind": "official_cdsco_pdf",
                        "is_revised": meta["is_revised"],
                        "is_duplicate": False,
                        "revision_note": "Revised alert replacing/updating earlier monthly listing" if meta["is_revised"] else None,
                        "publication_status": "staged",
                    })

    stats["records"] = len(records)
    return records, stats


def export_sqlite(records: list[dict[str, Any]], sqlite_path: Path) -> None:
    if sqlite_path.exists():
        sqlite_path.unlink()
    conn = sqlite3.connect(sqlite_path)
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE cdsco_alerts (
            record_uid TEXT PRIMARY KEY,
            product_name_original TEXT NOT NULL,
            product_name_norm TEXT NOT NULL,
            batch_number_original TEXT NOT NULL,
            batch_number_norm TEXT NOT NULL,
            manufacturer_original TEXT,
            manufacturer_norm TEXT,
            manufacture_date_raw TEXT,
            manufacture_date TEXT,
            expiry_date_raw TEXT,
            expiry_date TEXT,
            alert_type TEXT,
            reason_for_failure TEXT,
            reported_by TEXT,
            state_or_lab TEXT,
            firm_reply TEXT,
            remarks TEXT,
            reporting_month TEXT,
            reporting_label TEXT,
            source_file TEXT,
            source_page INTEGER,
            source_url TEXT,
            source_kind TEXT,
            is_revised INTEGER,
            is_duplicate INTEGER,
            publication_status TEXT
        )
        """
    )
    cur.execute("CREATE INDEX idx_cdsco_batch_norm ON cdsco_alerts(batch_number_norm)")
    cur.execute("CREATE INDEX idx_cdsco_product_norm ON cdsco_alerts(product_name_norm)")
    cur.execute("CREATE INDEX idx_cdsco_month ON cdsco_alerts(reporting_month)")
    for r in records:
        cur.execute(
            """
            INSERT OR REPLACE INTO cdsco_alerts VALUES (
                ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
            )
            """,
            (
                r["record_uid"], r["product_name_original"], r["product_name_norm"],
                r["batch_number_original"], r["batch_number_norm"],
                r["manufacturer_original"], r["manufacturer_norm"],
                r["manufacture_date_raw"], r["manufacture_date"],
                r["expiry_date_raw"], r["expiry_date"],
                r["alert_type"], r["reason_for_failure"], r["reported_by"],
                r["state_or_lab"], r["firm_reply"], r["remarks"],
                r["reporting_month"], r["reporting_label"],
                r["source_file"], r["source_page"], r["source_url"],
                r["source_kind"], int(r["is_revised"]), int(r["is_duplicate"]),
                r["publication_status"],
            ),
        )
    conn.commit()
    conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract structured CDSCO alert datasets from PDFs.")
    parser.add_argument("--pdf-dir", type=Path, default=PDF_DIR)
    parser.add_argument("--out-dir", type=Path, default=OUT_DIR)
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    STAGING_DIR.mkdir(parents=True, exist_ok=True)

    pdf_files = sorted(args.pdf_dir.glob("*.pdf"))
    seen_hashes: set[str] = set()
    all_records: list[dict[str, Any]] = []
    file_summary: list[dict[str, Any]] = []

    for pdf_path in pdf_files:
        try:
            recs, st = extract_pdf(pdf_path, seen_hashes)
            all_records.extend(recs)
            file_summary.append(st)
            print(f"  [{st['alert_type']:13s}] {st['reporting_month']} | {st['records']:4d} rows | dup={st['duplicate_file']} | {pdf_path.name}")
        except Exception as exc:
            print(f"  [ERROR        ] {pdf_path.name}: {exc}")
            file_summary.append({"file": pdf_path.name, "error": str(exc), "records": 0})

    # Deduplicate by (product_name_norm, batch_number_norm, reporting_month, alert_type)
    # Mark duplicates and link revisions cleanly
    seen_keys: dict[str, dict[str, Any]] = {}
    unique_records: list[dict[str, Any]] = []
    dup_count = 0
    for rec in all_records:
        key = f"{rec['batch_number_norm']}|{rec['product_name_norm'][:40]}"
        if rec["record_uid"] in seen_keys:
            rec["is_duplicate"] = True
            dup_count += 1
            continue
        if key in seen_keys:
            if rec["is_revised"]:
                rec["revision_note"] = f"Revised alert updating {seen_keys[key]['record_uid']} ({seen_keys[key]['reporting_label']})"
            else:
                rec["is_duplicate"] = True
                dup_count += 1
        seen_keys[rec["record_uid"]] = rec
        seen_keys[key] = rec
        unique_records.append(rec)

    # Save structured JSON
    json_path = args.out_dir / "cdsco_alerts.json"
    summary_path = args.out_dir / "extraction_summary.json"
    csv_path = args.out_dir / "cdsco_alerts.csv"
    sqlite_path = args.out_dir / "cdsco_alerts.sqlite"

    json_path.write_text(json.dumps(unique_records, ensure_ascii=False, indent=2), encoding="utf-8")
    summary_payload = {
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "pdf_count": len(pdf_files),
        "duplicate_files_skipped": sum(1 for f in file_summary if f.get("duplicate_file")),
        "raw_records_extracted": len(all_records),
        "unique_records": len(unique_records),
        "duplicate_rows_flagged": dup_count,
        "revised_alerts": sum(1 for r in unique_records if r["is_revised"]),
        "months_covered": sorted({r["reporting_month"] for r in unique_records}),
        "files": file_summary,
    }
    summary_path.write_text(json.dumps(summary_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    # Export CSV via pandas (preserving batch numbers as text with UTF-8 BOM)
    df = pd.DataFrame(unique_records)
    if not df.empty:
        df.drop(columns=["batch_number_raw_cell"], errors="ignore").to_csv(csv_path, index=False, encoding="utf-8-sig")
    export_sqlite(unique_records, sqlite_path)

    # Also mirror staging copy for human review workflow
    (STAGING_DIR / "alerts.json").write_text(json.dumps(unique_records[:100], ensure_ascii=False, indent=2), encoding="utf-8")
    if not df.empty:
        df.drop(columns=["batch_number_raw_cell"], errors="ignore").to_csv(STAGING_DIR / "alerts.csv", index=False, encoding="utf-8-sig")

    print(
        f"\nDone! Extracted {len(unique_records)} unique CDSCO alerts "
        f"({dup_count} duplicates flagged, {summary_payload['revised_alerts']} revised) "
        f"from {len(pdf_files)} PDFs across {len(summary_payload['months_covered'])} months."
    )
    print(f"Outputs:\n  {json_path}\n  {csv_path}\n  {sqlite_path}\n  {summary_path}")


if __name__ == "__main__":
    main()
