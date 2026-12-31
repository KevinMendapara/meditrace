"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BASE_DIR.parent

load_dotenv(BASE_DIR / ".env")
load_dotenv(ROOT_DIR / ".env")

APP_NAME = "MediTrace API"
APP_VERSION = "1.0.0"

# Database: SQLite by default for prototype; PostgreSQL supported via DATABASE_URL.
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'meditrace.db').as_posix()}")

# Security secrets (always override in production via environment variables)
JWT_SECRET = os.getenv("MEDTRACE_JWT_SECRET", "dev-only-jwt-secret-change-in-production-2027")
JWT_ALGORITHM = os.getenv("MEDTRACE_JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(os.getenv("MEDTRACE_JWT_EXPIRE_MINUTES", str(12 * 60)))

# Partner codes are private local configuration; deployment must supply all three.
ROLE_ACCESS_CODES = {
    "retailer": os.getenv("MEDTRACE_RETAILER_ACCESS_CODE", "MT-RET-2PhkDsqwV1e20i3a1hHh5MnV"),
    "wholesaler": os.getenv("MEDTRACE_WHOLESALER_ACCESS_CODE", "MT-WHO-qnOH154oMG-sA8w1oJ8s1DNs"),
    "manufacturer": os.getenv("MEDTRACE_MANUFACTURER_ACCESS_CODE", "MT-MFR-aZnicIEsRdn0p7d9uHKtrre-"),
}

# Server-side Ed25519 private key path (NEVER exposed to frontend)
SIGNING_KEY_PATH = Path(os.getenv("MEDTRACE_SIGNING_KEY_PATH", str(BASE_DIR / ".keys" / "ed25519_private.pem")))
SIGNING_KEY_PEM_B64 = os.getenv("MEDTRACE_SIGNING_KEY_PEM_B64", "").strip()
SIGNING_KEY_ID = os.getenv("MEDTRACE_SIGNING_KEY_ID", "mt-ed25519-k1")

# Upload directory & limits
UPLOAD_DIR = Path(os.getenv("MEDTRACE_UPLOAD_DIR", str(BASE_DIR / "uploads")))
MAX_UPLOAD_BYTES = int(os.getenv("MEDTRACE_MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))  # 10 MB

# Supabase Storage is accessed only by the backend with a private service role key.
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_STORAGE_BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "meditrace-private")
USE_SUPABASE_STORAGE = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
if os.getenv("MEDTRACE_REQUIRE_REMOTE_STORAGE", "false").lower() == "true" and not USE_SUPABASE_STORAGE:
    raise RuntimeError("Remote upload storage is required but Supabase Storage credentials are missing")
SEED_DEMO_DATA = os.getenv("MEDTRACE_SEED_DEMO_DATA", str(DATABASE_URL.startswith("sqlite"))).lower() == "true"

# Optional private Fabric Gateway bridge. Blockchain transactions contain audit
# identifiers and hashes only; full event details remain in the application DB.
FABRIC_BRIDGE_URL = os.getenv("MEDTRACE_FABRIC_BRIDGE_URL", "").rstrip("/")
FABRIC_BRIDGE_TOKEN = os.getenv("MEDTRACE_FABRIC_BRIDGE_TOKEN", "")

# CORS
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "MEDTRACE_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if origin.strip()
]

# Paths to extracted CDSCO alert dataset & QR directory
CDSCO_PROCESSED_JSON = ROOT_DIR / "datasets" / "processed" / "cdsco_alerts.json"
CDSCO_PDF_DIR = ROOT_DIR / "datasets" / "cdsco"
QR_OUTPUT_DIR = ROOT_DIR / "qr-codes"

# Mandatory disclaimer for NOT LISTED results
NOT_LISTED_DISCLAIMER = (
    "This batch was not found in the available alert database. "
    "This does not establish that the medicine is safe or approved."
)

QR_LIMIT_NOTICE = (
    "QR verification alone does not prove physical medicine authenticity or safety."
)
