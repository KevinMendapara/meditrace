"""
Comprehensive pytest suite for MediTrace API, Verification Engine, Security & RBAC.
Runs against an isolated temporary SQLite database so production/demo data is untouched.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

# Configure isolated test DB before importing app modules
_TMP_DIR = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = f"sqlite:///{(Path(_TMP_DIR.name) / 'test_meditrace.db').as_posix()}"
os.environ["MEDTRACE_JWT_SECRET"] = "test-jwt-secret-key-for-pytest-only"
os.environ["MEDTRACE_SIGNING_KEY_PATH"] = str(Path(_TMP_DIR.name) / "test_ed25519.pem")

import pytest
from fastapi.testclient import TestClient

from app.config import NOT_LISTED_DISCLAIMER
from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import AuditLog, CdscoAlert, Package
from app.seed import seed_database


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    with TestClient(app) as c:
        yield c
    engine.dispose()


def _login(client: TestClient, email: str, role: str, password: str = "demo123") -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_security_headers(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["database_connected"] is True
    assert body["approved_cdsco_alerts"] > 100
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"


def test_auth_and_rbac_enforcement(client: TestClient):
    # Wrong password rejected
    bad = client.post("/api/auth/login", json={"email": "consumer@meditrace.demo", "password": "wrong", "role": "consumer"})
    assert bad.status_code == 401

    # Role mismatch rejected
    mismatch = client.post("/api/auth/login", json={"email": "consumer@meditrace.demo", "password": "demo123", "role": "admin"})
    assert mismatch.status_code == 403

    # Unauthenticated admin route blocked
    assert client.get("/api/admin/users").status_code == 401

    # Consumer cannot access admin or manufacturer creation endpoints
    consumer_hdr = _login(client, "consumer@meditrace.demo", "consumer")
    assert client.get("/api/admin/users", headers=consumer_hdr).status_code == 403
    assert client.post("/api/manufacturer/medicines", headers=consumer_hdr, json={
        "product_code": "HACK-1", "name": "Bad", "strength": "5mg"
    }).status_code == 403


def test_verification_ed25519_qr_and_tampering(client: TestClient):
    consumer_hdr = _login(client, "consumer@meditrace.demo", "consumer")
    samples = client.get("/api/demo/samples").json()

    # Valid signed QR -> MANUFACTURER RECORD VERIFIED
    ok = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": samples["valid"]["qr_payload"], "input_method": "qr"})
    assert ok.status_code == 200
    data = ok.json()
    assert data["status"] == "MANUFACTURER RECORD VERIFIED"
    assert data["alert_status"] == "NOT LISTED"
    assert data["signature_valid"] is True
    assert data["disclaimer"] == NOT_LISTED_DISCLAIMER

    # Tampered signature -> SUSPICIOUS PACKAGE
    tampered = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": samples["tampered"]["qr_payload"], "input_method": "qr"})
    assert tampered.status_code == 200
    tdata = tampered.json()
    assert tdata["status"] == "SUSPICIOUS PACKAGE"
    assert tdata["signature_valid"] is False

    # Expired package -> EXPIRED
    exp = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": samples["expired"]["qr_payload"], "input_method": "qr"})
    assert exp.status_code == 200
    assert exp.json()["status"] == "EXPIRED"

    # Recalled package -> SUSPICIOUS PACKAGE
    rec = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": samples["recalled"]["qr_payload"], "input_method": "qr"})
    assert rec.status_code == 200
    assert rec.json()["status"] == "SUSPICIOUS PACKAGE"


def test_exact_ocr_confusable_near_match_and_unreadable(client: TestClient):
    consumer_hdr = _login(client, "consumer@meditrace.demo", "consumer")

    # Real CDSCO June 2025 Central NSQ batch P24L220
    exact = client.post("/api/verify", headers=consumer_hdr, json={"batch_number": "P24L220", "product_name": "Dexamethasone"})
    assert exact.status_code == 200
    assert exact.json()["alert_status"] == "MATCH"
    assert exact.json()["status"] == "SUSPICIOUS PACKAGE"
    assert exact.json()["matched_alert"]["source_file"] == "CDSCO NSQ june25.pdf"

    # OCR confusable error: trailing 0 read as letter O
    ocr_fix = client.post("/api/verify", headers=consumer_hdr, json={"batch_number": "P24L22O", "product_name": "Dexamethasone", "input_method": "ocr"})
    assert ocr_fix.status_code == 200
    assert ocr_fix.json()["alert_status"] == "MATCH"

    # Single-char edit typo -> NEAR MATCH
    near = client.post("/api/verify", headers=consumer_hdr, json={"batch_number": "P24L221", "product_name": "Dexamethasone"})
    assert near.status_code == 200
    assert near.json()["alert_status"] == "NEAR MATCH"

    # Unlisted batch -> NOT LISTED + mandatory disclaimer
    unlisted = client.post("/api/verify", headers=consumer_hdr, json={"batch_number": "UNIQUE-SAFE-999999"})
    assert unlisted.status_code == 200
    assert unlisted.json()["alert_status"] == "NOT LISTED"
    assert unlisted.json()["disclaimer"] == NOT_LISTED_DISCLAIMER

    # Unreadable empty scan -> rescan_required=True, NEVER NOT LISTED
    unreadable = client.post("/api/verify", headers=consumer_hdr, json={"ocr_text": "   ", "input_method": "ocr"})
    assert unreadable.status_code == 200
    assert unreadable.json()["rescan_required"] is True
    assert unreadable.json()["alert_status"] == "UNREADABLE"


def test_repeated_serial_anomaly_detection(client: TestClient):
    consumer_hdr = _login(client, "consumer@meditrace.demo", "consumer")
    with SessionLocal() as db:
        pkg = db.query(Package).offset(10).limit(1).one()
        raw_qr = pkg.qr_payload

    r1 = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": raw_qr, "input_method": "qr"}).json()
    r2 = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": raw_qr, "input_method": "qr"}).json()
    r3 = client.post("/api/verify", headers=consumer_hdr, json={"qr_payload": raw_qr, "input_method": "qr"}).json()
    assert r1["repeated_scan_count"] == 0
    assert r2["repeated_scan_count"] == 1
    assert r3["repeated_scan_count"] >= 2
    assert r3["status"] == "SUSPICIOUS PACKAGE"


def test_manufacturer_batch_qr_and_end_to_end_supply_chain(client: TestClient):
    mfr_hdr = _login(client, "manufacturer@meditrace.demo", "manufacturer")
    wh_hdr = _login(client, "wholesaler@meditrace.demo", "wholesaler")
    ret_hdr = _login(client, "retailer@meditrace.demo", "retailer")

    # 1. Manufacturer registers medicine & batch & issues signed QR
    med_res = client.post("/api/manufacturer/medicines", headers=mfr_hdr, json={
        "product_code": "MT-TEST-900", "name": "TestCef 250", "strength": "250 mg",
        "storage_instructions": "Store below 25°C.",
    })
    assert med_res.status_code == 201
    med_id = med_res.json()["id"]

    batch_res = client.post("/api/manufacturer/batches", headers=mfr_hdr, json={
        "medicine_id": med_id, "batch_number": "TC26001", "manufacture_date": "2026-01-01",
        "expiry_date": "2028-01-01", "quantity_manufactured": 500,
    })
    assert batch_res.status_code == 201
    batch_id = batch_res.json()["id"]

    pkg_res = client.post("/api/manufacturer/packages", headers=mfr_hdr, json={"batch_id": batch_id, "count": 2})
    assert pkg_res.status_code == 201
    assert len(pkg_res.json()["issued"]) == 2

    # 2. Wholesaler creates shipment & simulates RFID scan & flags discrepancy
    shp_res = client.post("/api/wholesaler/shipments", headers=wh_hdr, json={
        "batch_id": batch_id, "cartons_expected": 5, "quantity_expected": 100, "destination_text": "Test Pharmacy",
    })
    assert shp_res.status_code == 201
    shp_id = shp_res.json()["id"]

    ev_res = client.post(f"/api/wholesaler/shipments/{shp_id}/events", headers=wh_hdr, json={
        "event_type": "handover", "quantity_observed": 94, "seal_status": "broken", "source": "simulated_rfid",
    })
    assert ev_res.status_code == 201
    assert ev_res.json()["discrepancy_flagged"] is True
    assert ev_res.json()["source"] == "simulated_rfid"

    # 3. Retailer adds inventory, records sale, and quarantines stock
    inv_res = client.post("/api/retailer/inventory", headers=ret_hdr, json={
        "batch_id": batch_id, "quantity_on_hand": 20, "reorder_level": 5, "unit_price": 50,
    })
    assert inv_res.status_code == 201
    inv_id = inv_res.json()["id"]

    sale_res = client.post("/api/retailer/sales", headers=ret_hdr, json={"batch_id": batch_id, "quantity": 4, "unit_price": 50})
    assert sale_res.status_code == 201
    assert sale_res.json()["remaining_stock"] == 16

    q_res = client.post(f"/api/retailer/inventory/{inv_id}/quarantine", headers=ret_hdr, json={
        "action": "hold", "quantity": 16, "reason": "Shipment seal exception",
    })
    assert q_res.status_code == 200
    assert q_res.json()["quarantine_status"] == "held"

    # Selling quarantined stock must be rejected
    blocked_sale = client.post("/api/retailer/sales", headers=ret_hdr, json={"batch_id": batch_id, "quantity": 1, "unit_price": 50})
    assert blocked_sale.status_code == 400


def test_admin_review_audit_chain_and_sync_delta(client: TestClient):
    admin_hdr = _login(client, "admin@meditrace.demo", "admin")

    # Sync bundle returns approved alerts, batches & Ed25519 public key (NO private key!)
    sync = client.get("/api/sync/delta")
    assert sync.status_code == 200
    sdata = sync.json()
    assert sdata["alert_count"] > 100
    assert "PUBLIC KEY" in sdata["public_key"]["public_key_pem"]
    assert "PRIVATE KEY" not in str(sdata)

    # Admin can approve a staged CDSCO alert
    staged = client.get("/api/alerts?status_filter=staged", headers=admin_hdr).json()
    if staged:
        aid = staged[0]["id"]
        rev = client.post(f"/api/admin/cdsco/alerts/{aid}/review", headers=admin_hdr, json={"publication_status": "approved"})
        assert rev.status_code == 200
        assert rev.json()["publication_status"] == "approved"

    # Hash-chained audit log verification must pass
    chain = client.get("/api/admin/audit-verify", headers=admin_hdr).json()
    assert chain["valid"] is True
    assert chain["checked"] >= 5


def test_complaint_registration_with_validation(client: TestClient):
    consumer_hdr = _login(client, "consumer@meditrace.demo", "consumer")
    res = client.post(
        "/api/complaints",
        headers=consumer_hdr,
        data={
            "product_name": "Cefarin",
            "batch_number": "CF25071",
            "category": "packaging_defect",
            "severity": "medium",
            "description": "Blister foil corner lifted during purchase.",
        },
    )
    assert res.status_code == 201
    assert res.json()["complaint_code"].startswith("CMP-")
