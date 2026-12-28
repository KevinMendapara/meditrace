"""
Multi-factor pharmaceutical verification engine for MediTrace.

Implements:
  - QR payload parsing (MEDTRACE2 Ed25519-signed, GS1 Application Identifiers, raw JSON)
  - OCR confusable normalization (O/0, I/L/1, S/5)
  - Exact batch matching + bounded Levenshtein fuzzy matching
  - Closed-set candidate scoring combining product name, manufacturer, batch number, and expiry date
  - Digital signature verification (server-side Ed25519 public key)
  - Manufacturer registry verification & recall status checking
  - Expiry validation & repeated-serial scan anomaly detection
  - Mandatory hackathon statuses: MATCH / NEAR MATCH / NOT LISTED
  - Separate verification status: MANUFACTURER RECORD VERIFIED / SUSPICIOUS PACKAGE / EXPIRED / UNABLE TO VERIFY
  - Mandatory NOT LISTED disclaimer and unreadable rescan prompt
"""

from __future__ import annotations

import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import NOT_LISTED_DISCLAIMER, QR_LIMIT_NOTICE
from app.models import Batch, CdscoAlert, Medicine, Package, Recall, ScanHistory
from app.security import parse_and_verify_package_qr

CONFUSABLES = str.maketrans({"O": "0", "I": "1", "L": "1", "S": "5"})


def normalize_batch_ocr(value: str | None) -> str:
    """Strip punctuation/spaces and collapse common OCR confusables."""
    cleaned = re.sub(r"[^A-Z0-9]", "", str(value or "").upper())
    return cleaned.translate(CONFUSABLES)


def normalize_batch_strict(value: str | None) -> str:
    return re.sub(r"[^A-Z0-9]", "", str(value or "").upper())


def normalize_text(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()


def token_similarity(a: str | None, b: str | None) -> float:
    na, nb = normalize_text(a), normalize_text(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    if na in nb or nb in na:
        return 0.85
    ta, tb = set(na.split()), set(nb.split())
    stop = {"ip", "bp", "usp", "tablets", "tablet", "injection", "inj", "capsules", "capsule", "syrup", "mg", "ml", "ltd", "pvt", "private", "limited", "ms", "pharma", "pharmaceuticals"}
    ta_c = ta - stop or ta
    tb_c = tb - stop or tb
    inter = len(ta_c & tb_c)
    union = len(ta_c | tb_c)
    return inter / union if union else 0.0


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if len(a) > len(b):
        a, b = b, a
    row = list(range(len(a) + 1))
    for j, cb in enumerate(b, 1):
        nxt = [j]
        for i, ca in enumerate(a, 1):
            nxt.append(min(nxt[-1] + 1, row[i] + 1, row[i - 1] + (ca != cb)))
        row = nxt
    return row[-1]


def parse_flexible_date(raw: str | None) -> date | None:
    if not raw:
        return None
    s = str(raw).strip()
    m = re.match(r"^(20\d{2}|19\d{2})-(\d{1,2})-(\d{1,2})", s)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None
    m = re.match(r"^(\d{1,2})[-/](\d{1,2})[-/](20\d{2})$", s)
    if m:
        try:
            return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            return None
    m = re.match(r"^(\d{1,2})[-/](20\d{2}|\d{2})$", s)
    if m:
        mo, yr = int(m.group(1)), int(m.group(2))
        if yr < 100:
            yr += 2000
        if 1 <= mo <= 12:
            return date(yr, mo, 28)
    m = re.match(r"^([A-Za-z]{3,9})[\s\-/]*(20\d{2}|\d{2})$", s)
    if m:
        months = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6, "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12}
        mo = months.get(m.group(1)[:3].lower())
        yr = int(m.group(2))
        if yr < 100:
            yr += 2000
        if mo:
            return date(yr, mo, 28)
    return None


def parse_gs1_payload(raw: str) -> dict[str, Any] | None:
    """Parse common GS1 / Schedule H2 QR strings with AIs (01) GTIN, (10) Batch, (17) Expiry, (21) Serial."""
    text = raw.strip()
    if "(10)" not in text and not re.search(r"01\d{14}.*10", text):
        return None
    result: dict[str, Any] = {}
    gtin = re.search(r"\(01\)(\d{14})", text)
    batch = re.search(r"\(10\)([^\(\x1d\s]+)", text)
    exp = re.search(r"\(17\)(\d{6})", text)
    serial = re.search(r"\(21\)([^\(\x1d\s]+)", text)
    if gtin:
        result["gtin"] = gtin.group(1)
    if batch:
        result["batch_number"] = batch.group(1)
    if serial:
        result["serial_number"] = serial.group(1)
    if exp:
        yy, mm, dd = int(exp.group(1)[:2]), int(exp.group(1)[2:4]), int(exp.group(1)[4:6])
        dd = dd if dd > 0 else 28
        try:
            result["expiry_date"] = date(2000 + yy, mm, dd).isoformat()
        except ValueError:
            pass
    return result if result else None


def extract_fields_from_ocr_text(text: str) -> dict[str, str | None]:
    """Extract batch number, expiry, and likely product text from raw OCR output."""
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    batch = None
    for pat in (
        r"(?:BATCH\s*(?:NO\.?|NUMBER|#)?|B\.?\s*NO\.?|LOT\s*(?:NO\.?)?|BN)[\s:./#-]*([A-Z0-9][A-Z0-9\-/]{2,18})",
        r"\b([A-Z]{1,4}\d{3,}[A-Z0-9\-]{0,8})\b",
        r"\b(\d{6,10}[A-Z]?)\b",
    ):
        m = re.search(pat, cleaned, re.IGNORECASE)
        if m:
            candidate = m.group(1).strip("-/.")
            if len(candidate) >= 3:
                batch = candidate
                break
    exp = None
    for pat in (
        r"(?:EXP\.?(?:IRY)?(?:\s*DATE)?|USE\s*BEFORE)[\s:./#-]*([A-Z]{3,9}[\s\-/]*20\d{2}|[A-Z]{3,9}[\s\-/]*\d{2}|\d{1,2}[-/]\d{2,4}|\d{1,2}[-/]\d{1,2}[-/]20\d{2})",
    ):
        m = re.search(pat, cleaned, re.IGNORECASE)
        if m:
            exp = m.group(1).strip()
            break
    return {"batch_number": batch, "expiry_date": exp}


def _alert_to_dict(alert: CdscoAlert, distance: int = 0, score: float = 1.0) -> dict[str, Any]:
    return {
        "id": alert.id,
        "record_uid": alert.record_uid,
        "product_name": alert.product_name_original,
        "manufacturer": alert.manufacturer_original,
        "batch_number": alert.batch_number_original,
        "manufacture_date_raw": alert.manufacture_date_raw,
        "expiry_date_raw": alert.expiry_date_raw,
        "expiry_date": alert.expiry_date.isoformat() if alert.expiry_date else None,
        "alert_type": alert.alert_type,
        "reason_for_failure": alert.reason_for_failure,
        "reported_by": alert.reported_by,
        "state_or_lab": alert.state_or_lab,
        "remarks": alert.remarks,
        "reporting_month": alert.reporting_month,
        "reporting_label": alert.reporting_label,
        "source_file": alert.source_file,
        "source_page": alert.source_page,
        "source_url": alert.source_url,
        "source_kind": alert.source_kind,
        "is_revised": alert.is_revised,
        "edit_distance": distance,
        "confidence_score": round(score, 4),
    }


def run_verification(
    db: Session,
    *,
    qr_payload: str | None = None,
    product_name: str | None = None,
    manufacturer: str | None = None,
    batch_number: str | None = None,
    expiry_date: str | None = None,
    serial_number: str | None = None,
    ocr_text: str | None = None,
    input_method: str = "manual",
    user_id: int | None = None,
    persist_scan: bool = True,
) -> dict[str, Any]:
    started = time.perf_counter()

    qr_raw = (qr_payload or "").strip()
    signature_valid: bool | None = None
    signature_method: str = "none"
    parsed_qr: dict[str, Any] | None = None
    gs1_data: dict[str, Any] | None = None

    if qr_raw:
        if qr_raw.startswith("MEDTRACE2:"):
            parsed_qr, signature_valid, signature_method = parse_and_verify_package_qr(qr_raw)
        elif qr_raw.startswith("{"):
            try:
                parsed_qr = json.loads(qr_raw)
                signature_method = "unsigned_json"
            except Exception:
                parsed_qr = None
        else:
            gs1_data = parse_gs1_payload(qr_raw)
            if gs1_data:
                parsed_qr = gs1_data
                signature_method = "gs1_ai"
            elif re.match(r"^[A-Za-z0-9\-/]{3,40}$", qr_raw):
                parsed_qr = {"batch_number": qr_raw}
                signature_method = "plain_barcode"

    if ocr_text and not (batch_number or (parsed_qr and parsed_qr.get("batch_number"))):
        extracted = extract_fields_from_ocr_text(ocr_text)
        batch_number = extracted.get("batch_number") or batch_number
        expiry_date = extracted.get("expiry_date") or expiry_date

    # Merge scanned details (QR takes precedence over empty form fields)
    p_name = (parsed_qr or {}).get("product_name") or product_name or ""
    p_mfr = (parsed_qr or {}).get("manufacturer") or manufacturer or ""
    p_batch = (parsed_qr or {}).get("batch_number") or batch_number or ""
    p_exp_raw = (parsed_qr or {}).get("expiry_date") or expiry_date or ""
    p_serial = (parsed_qr or {}).get("serial_number") or serial_number or ""

    p_batch = str(p_batch).strip()
    p_name = str(p_name).strip()
    p_mfr = str(p_mfr).strip()
    p_serial = str(p_serial).strip()

    # Detect malformed signed QR immediately
    if qr_raw.startswith("MEDTRACE2:") and parsed_qr is None:
        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        result = {
            "status": "SUSPICIOUS PACKAGE",
            "alert_status": "NOT LISTED",
            "message": QR_LIMIT_NOTICE,
            "findings": [
                "Package QR signature container is corrupted or tampered with.",
                "Do not rely on this label. Request pharmacist verification.",
            ],
            "disclaimer": NOT_LISTED_DISCLAIMER,
            "rescan_required": False,
            "signature_valid": False,
            "signature_method": signature_method,
            "latency_ms": latency_ms,
            "product": {"raw_qr": qr_raw[:120]},
            "matched_alert": None,
            "near_matches": [],
            "manufacturer_record": None,
        }
        return result

    # Unreadable input -> prompt rescan (NEVER return NOT LISTED!)
    if not p_batch and not p_name and not p_serial:
        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        return {
            "status": "UNABLE TO VERIFY",
            "alert_status": "UNREADABLE",
            "message": "The label or code could not be read reliably. Please rescan in better lighting or enter the batch number manually.",
            "findings": [
                "No readable batch number, medicine name, or package serial could be extracted.",
                "MediTrace does not mark unreadable scans as NOT LISTED to prevent false reassurance.",
            ],
            "disclaimer": None,
            "rescan_required": True,
            "signature_valid": None,
            "signature_method": signature_method,
            "latency_ms": latency_ms,
            "product": None,
            "matched_alert": None,
            "near_matches": [],
            "manufacturer_record": None,
        }

    batch_norm_ocr = normalize_batch_ocr(p_batch)
    batch_norm_strict = normalize_batch_strict(p_batch)
    parsed_expiry = parse_flexible_date(p_exp_raw)

    findings: list[str] = []

    # 1. Check Package & Manufacturer registry
    pkg_obj: Package | None = None
    batch_obj: Batch | None = None
    med_obj: Medicine | None = None

    if p_serial:
        pkg_obj = db.execute(select(Package).where(Package.serial_number == p_serial)).scalar_one_or_none()
        if pkg_obj:
            batch_obj = pkg_obj.batch
            med_obj = batch_obj.medicine
            if not p_batch:
                p_batch = batch_obj.batch_number
                batch_norm_ocr = normalize_batch_ocr(p_batch)
                batch_norm_strict = normalize_batch_strict(p_batch)
            if not p_name:
                p_name = med_obj.name
            if not p_mfr:
                p_mfr = med_obj.manufacturer.legal_name
            if not parsed_expiry:
                parsed_expiry = batch_obj.expiry_date

    if not batch_obj and batch_norm_ocr:
        batch_obj = db.execute(
            select(Batch).where(
                (Batch.batch_number_norm == batch_norm_ocr)
                | (func.upper(Batch.batch_number) == p_batch.upper())
            )
        ).scalars().first()
        if batch_obj:
            med_obj = batch_obj.medicine
            if not parsed_expiry:
                parsed_expiry = batch_obj.expiry_date

    if not med_obj and p_name:
        meds = db.execute(select(Medicine)).scalars().all()
        best_med = max(meds, key=lambda m: token_similarity(p_name, m.name), default=None)
        if best_med and token_similarity(p_name, best_med.name) >= 0.7:
            med_obj = best_med

    # Digital signature finding
    if signature_valid is True:
        findings.append("Ed25519 digital signature on package identifier is VALID (proves code integrity, not physical contents).")
    elif signature_valid is False:
        findings.append("ALERT: Ed25519 digital signature is INVALID — package code may have been altered or counterfeited.")
    elif qr_raw and signature_method == "gs1_ai":
        findings.append("GS1 / Schedule H2 Application Identifier barcode parsed (no cryptographic signature present).")

    # Package / Registry status
    active_recall: Recall | None = None
    if batch_obj:
        active_recall = db.execute(
            select(Recall).where(Recall.batch_id == batch_obj.id, Recall.status == "active")
        ).scalars().first()

    if pkg_obj and batch_obj and med_obj:
        findings.append(
            f"Registered package serial '{pkg_obj.serial_number}' found under "
            f"{med_obj.manufacturer.legal_name} ({med_obj.manufacturer.verification_status})."
        )
        if pkg_obj.status == "void" or pkg_obj.status == "recalled":
            findings.append(f"Package serial status is '{pkg_obj.status.upper()}'.")
    elif batch_obj and med_obj:
        findings.append(
            f"Batch '{batch_obj.batch_number}' matches manufacturer registry record: "
            f"{med_obj.name} {med_obj.strength} by {med_obj.manufacturer.legal_name}."
        )
    else:
        findings.append("No matching manufacturer batch record found in the MediTrace registry.")

    if active_recall:
        findings.append(f"ACTIVE MANUFACTURER RECALL ({active_recall.recall_code}): {active_recall.reason}")

    # 2. Repeated-scan anomaly detection (when package serial is known)
    repeated_scan_count = 0
    if p_serial:
        cutoff = datetime.now(timezone.utc) - timedelta(days=30)
        repeated_scan_count = db.execute(
            select(func.count(ScanHistory.id)).where(
                ScanHistory.serial_number == p_serial,
                ScanHistory.scanned_at >= cutoff,
            )
        ).scalar_one()
        if repeated_scan_count >= 2:
            findings.append(
                f"ANOMALY: Package serial '{p_serial}' has been scanned {repeated_scan_count} times "
                "in the last 30 days — possible duplicated/cloned QR code."
            )
        elif repeated_scan_count == 1:
            findings.append(
                f"Note: Package serial '{p_serial}' was scanned once previously in the last 30 days."
            )

    # 3. Search approved CDSCO alert ledger (exact + OCR-normalized + bounded Levenshtein + closed-set scoring)
    approved_alerts = db.execute(
        select(CdscoAlert).where(CdscoAlert.publication_status == "approved")
    ).scalars().all()

    exact_match: CdscoAlert | None = None
    exact_score = 0.0
    near_candidates: list[tuple[float, int, CdscoAlert]] = []

    for alert in approved_alerts:
        a_norm_ocr = alert.batch_number_norm
        a_norm_strict = normalize_batch_strict(alert.batch_number_original)
        if not a_norm_ocr or not batch_norm_ocr:
            continue

        prod_sim = token_similarity(p_name, alert.product_name_original) if p_name else 0.5
        mfr_sim = token_similarity(p_mfr, alert.manufacturer_original) if p_mfr else 0.5
        exp_match = (
            1.0
            if (parsed_expiry and alert.expiry_date and parsed_expiry.year == alert.expiry_date.year and parsed_expiry.month == alert.expiry_date.month)
            else 0.0
            if (parsed_expiry and alert.expiry_date)
            else 0.5
        )

        # Exact match (strict or OCR-confusable identical)
        if a_norm_strict == batch_norm_strict or a_norm_ocr == batch_norm_ocr:
            ocr_corrected = a_norm_strict != batch_norm_strict
            # Closed-set disambiguation: if user gave a product name that clearly disagrees, downgrade to NEAR MATCH
            combined = 0.60 + 0.20 * prod_sim + 0.10 * mfr_sim + 0.10 * exp_match
            if p_name and prod_sim < 0.2 and len(batch_norm_ocr) <= 4:
                near_candidates.append((combined * 0.8, 0, alert))
            elif ocr_corrected and len(batch_norm_ocr) >= 4:
                # Still a strong MATCH if OCR confusable (e.g. O vs 0, I vs 1, S vs 5)
                if combined > exact_score:
                    exact_match = alert
                    exact_score = combined
            elif combined > exact_score:
                exact_match = alert
                exact_score = combined
            continue

        # Bounded Levenshtein distance for near match (handles 1–2 char OCR/typo errors)
        max_len = max(len(batch_norm_ocr), len(a_norm_ocr))
        if max_len < 4:
            continue
        max_dist = 1 if max_len <= 6 else 2
        if abs(len(batch_norm_ocr) - len(a_norm_ocr)) > max_dist:
            continue
        dist = levenshtein(batch_norm_ocr, a_norm_ocr)
        if dist <= max_dist:
            # Closed-set candidate score
            batch_sim = max(0.0, 1.0 - dist / max_len)
            score = 0.55 * batch_sim + 0.25 * prod_sim + 0.10 * mfr_sim + 0.10 * exp_match
            # Suppress noisy 2-edit hits on unrelated product names
            if dist == 2 and p_name and prod_sim < 0.35:
                continue
            near_candidates.append((score, dist, alert))

    near_candidates.sort(key=lambda x: (-x[0], x[1]))

    matched_alert_dict = None
    near_match_dicts: list[dict[str, Any]] = []

    if exact_match is not None:
        alert_status = "MATCH"
        matched_alert_dict = _alert_to_dict(exact_match, distance=0, score=exact_score)
        ocr_note = (
            " (matched after OCR character normalization O/0, I/1, S/5)"
            if normalize_batch_strict(exact_match.batch_number_original) != batch_norm_strict
            else ""
        )
        findings.append(
            f"CDSCO ALERT MATCH{ocr_note}: {exact_match.product_name_original} | "
            f"Batch {exact_match.batch_number_original} | {exact_match.alert_type} ({exact_match.reporting_label}) | "
            f"Source: {exact_match.source_file} p.{exact_match.source_page}."
        )
        if exact_match.reason_for_failure:
            findings.append(f"Reported failure reason: {exact_match.reason_for_failure}")
    elif near_candidates:
        alert_status = "NEAR MATCH"
        top_score, top_dist, top_alert = near_candidates[0]
        matched_alert_dict = _alert_to_dict(top_alert, distance=top_dist, score=top_score)
        near_match_dicts = [_alert_to_dict(a, distance=d, score=s) for s, d, a in near_candidates[:3]]
        findings.append(
            f"CDSCO NEAR MATCH (edit distance {top_dist}): Possible match to "
            f"{top_alert.product_name_original} batch '{top_alert.batch_number_original}' "
            f"({top_alert.alert_type}, {top_alert.reporting_label}). Compare full label carefully."
        )
    else:
        alert_status = "NOT LISTED"
        findings.append(
            f"Batch '{p_batch}' was not found in the {len(approved_alerts)} approved CDSCO alert records."
        )

    # 4. Expiry check
    expiry_status = "unknown"
    is_expired = False
    is_expiring_soon = False
    if parsed_expiry:
        today = date.today()
        if parsed_expiry < today:
            expiry_status = "expired"
            is_expired = True
            findings.append(f"EXPIRED: Expiry date ({parsed_expiry.isoformat()}) has passed.")
        elif parsed_expiry <= today + timedelta(days=90):
            expiry_status = "expiring_soon"
            is_expiring_soon = True
            findings.append(f"Warning: Batch expires soon ({parsed_expiry.isoformat()}).")
        else:
            expiry_status = "valid"
            findings.append(f"Expiry date ({parsed_expiry.isoformat()}) is in the future.")
    elif p_exp_raw:
        findings.append(f"Could not parse supplied expiry date '{p_exp_raw}'. Check the physical pack.")

    # 5. Compute overall verification status (keeping alert_status independent!)
    if (
        alert_status == "MATCH"
        or signature_valid is False
        or repeated_scan_count >= 2
        or active_recall is not None
        or (pkg_obj and pkg_obj.status in {"void", "recalled"})
    ):
        overall_status = "SUSPICIOUS PACKAGE"
    elif is_expired:
        overall_status = "EXPIRED"
    elif alert_status == "NEAR MATCH":
        overall_status = "SUSPICIOUS PACKAGE"
    elif batch_obj and med_obj and signature_valid is not False:
        overall_status = "MANUFACTURER RECORD VERIFIED"
    else:
        overall_status = "UNABLE TO VERIFY"

    disclaimer = NOT_LISTED_DISCLAIMER if alert_status == "NOT LISTED" else None

    # Build supplied manufacturer product info (ONLY from verified registry record — never fabricate medical instructions!)
    mfr_record = None
    if med_obj:
        mfr_record = {
            "medicine_id": med_obj.id,
            "product_code": med_obj.product_code,
            "name": med_obj.name,
            "generic_name": med_obj.generic_name,
            "strength": med_obj.strength,
            "dosage_form": med_obj.dosage_form,
            "manufacturer": med_obj.manufacturer.legal_name,
            "manufacturer_status": med_obj.manufacturer.verification_status,
            "batch_number": batch_obj.batch_number if batch_obj else None,
            "serial_number": pkg_obj.serial_number if pkg_obj else None,
            "manufacture_date": batch_obj.manufacture_date.isoformat() if batch_obj else None,
            "expiry_date": batch_obj.expiry_date.isoformat() if batch_obj else None,
            "storage_instructions": med_obj.storage_instructions,
            "official_info_summary": med_obj.official_info_summary,
            "official_info_url": med_obj.official_info_url,
            "contraindications": med_obj.contraindications,
            "warnings": med_obj.warnings,
            "is_demo": med_obj.is_demo,
            "batch_status": batch_obj.status if batch_obj else None,
        }

    latency_ms = round((time.perf_counter() - started) * 1000, 2)

    result = {
        "status": overall_status,
        "alert_status": alert_status,
        "expiry_status": expiry_status,
        "is_expiring_soon": is_expiring_soon,
        "message": QR_LIMIT_NOTICE,
        "findings": findings,
        "disclaimer": disclaimer,
        "rescan_required": False,
        "signature_valid": signature_valid,
        "signature_method": signature_method,
        "repeated_scan_count": repeated_scan_count,
        "latency_ms": latency_ms,
        "product": {
            "product_name": p_name or (med_obj.name if med_obj else None),
            "manufacturer": p_mfr or (med_obj.manufacturer.legal_name if med_obj else None),
            "batch_number": p_batch or None,
            "serial_number": p_serial or None,
            "expiry_date": parsed_expiry.isoformat() if parsed_expiry else (p_exp_raw or None),
        },
        "manufacturer_record": mfr_record,
        "matched_alert": matched_alert_dict,
        "near_matches": near_match_dicts,
        "ledger_count": len(approved_alerts),
    }

    if persist_scan:
        scan = ScanHistory(
            user_id=user_id,
            package_id=pkg_obj.id if pkg_obj else None,
            batch_id=batch_obj.id if batch_obj else None,
            serial_number=p_serial or None,
            batch_number_input=p_batch or None,
            product_name_input=p_name or None,
            input_method=input_method,
            manufacturer_status=overall_status,
            alert_status=alert_status,
            expiry_status=expiry_status,
            latency_ms=latency_ms,
            result_snapshot={
                "status": overall_status,
                "alert_status": alert_status,
                "expiry_status": expiry_status,
                "product_name": result["product"]["product_name"],
                "batch_number": p_batch,
                "matched_source": matched_alert_dict["source_file"] if matched_alert_dict else None,
            },
        )
        db.add(scan)
        db.commit()

    return result
