# MediTrace — API Reference, Security & Deployment Guide

## 1. Core API Endpoints

Full interactive OpenAPI/Swagger documentation is served at `http://localhost:8000/docs`.

| Method | Path | Role Access | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check, DB dialect, loaded alert count |
| `GET` | `/api/public-key` | Public | Ed25519 public key for signature verification |
| `GET` | `/api/sync/delta` | Public | Offline sync bundle (approved alerts, batches, recalls, public key) |
| `POST` | `/api/auth/login` | Public | Issue JWT access token (bcrypt verified) |
| `POST` | `/api/auth/register` | Public | Consumer self-registration |
| `GET` | `/api/me` | Authenticated | Current user profile & role |
| `GET` | `/api/dashboard/{role}` | Role-scoped | Role dashboard metrics, chart series, recent activity |
| `POST` | `/api/verify` | Optional auth | Multi-factor verification engine (QR / OCR / manual) |
| `GET` | `/api/verify/history` | Authenticated | User scan history (all for Admin) |
| `GET` | `/api/demo/samples` | Public | Pre-built valid, expired, recalled, tampered, and listed test payloads |
| `GET/POST` | `/api/retailer/inventory` | Retailer/Admin | Batch inventory CRUD & filtering |
| `POST` | `/api/retailer/inventory/{id}/quarantine` | Retailer/Admin | Hold / release / dispose stock with audit log |
| `POST` | `/api/retailer/sales`, `/purchases` | Retailer/Admin | Stock movements with quarantined-batch sale block |
| `GET` | `/api/retailer/inventory/export` | Retailer/Admin | Stream CSV inventory report |
| `GET/POST` | `/api/wholesaler/shipments` | Wholesaler/Admin | Shipment manifest management |
| `POST` | `/api/wholesaler/shipments/{id}/events` | Wholesaler/Retailer/Admin | Log handover, seal check, or simulated RFID event |
| `GET/POST` | `/api/wholesaler/rfid-tags` | Wholesaler/Admin | Simulated RFID tag registry (UID stored SHA-256 hashed) |
| `POST` | `/api/wholesaler/rfid-simulate-scan` | Wholesaler/Admin | Trigger clearly labelled simulated RFID gate read |
| `POST` | `/api/manufacturer/medicines` | Manufacturer/Admin | Register medicine with storage & supplied official warnings |
| `POST` | `/api/manufacturer/batches` | Manufacturer/Admin | Create batch (enforces `expiry_date >= manufacture_date`) |
| `GET/POST` | `/api/manufacturer/packages` | Manufacturer/Admin | Issue unique Ed25519-signed QR serials |
| `POST` | `/api/manufacturer/quality-reports` | Manufacturer/Admin | Upload CoA PDF/image & compute SHA-256 integrity hash |
| `POST` | `/api/manufacturer/recalls` | Manufacturer/Admin | Initiate recall, quarantine holding stock, notify retailers |
| `GET/POST/PATCH` | `/api/complaints` | Consumer / Mfr / Admin | Submit concern with image upload; triage/resolve queue |
| `GET/POST/PATCH` | `/api/admin/users` | Admin | Provision and manage user status & roles |
| `POST` | `/api/admin/manufacturers/{id}/verify` | Admin | Approve / suspend manufacturer verification |
| `POST` | `/api/admin/cdsco/upload-pdf` | Admin | Upload CDSCO PDF, extract rows, stage for review |
| `POST` | `/api/admin/cdsco/alerts/{id}/review` | Admin | Approve / reject staged alerts before publication |
| `GET` | `/api/admin/audit-logs`, `/audit-verify` | Admin | View hash-chained audit logs & verify chain integrity |

## 2. Production Deployment (PostgreSQL + HTTPS)

1. Provision a PostgreSQL 15+ database (`meditrace_db`).
2. Set `DATABASE_URL=postgresql+psycopg2://USER:PASS@HOST:5432/meditrace_db`, a strong `MEDTRACE_JWT_SECRET`, and persistent `MEDTRACE_SIGNING_KEY_PATH`.
3. Run Alembic migrations:
   ```bash
   cd backend
   alembic upgrade head
   ```
4. Launch FastAPI behind a reverse proxy (Nginx / Caddy / Cloud Run) with TLS 1.3 enabled:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
   ```
5. Build the React PWA with `VITE_API_URL=https://api.yourdomain.com npm run build` and serve `frontend/dist/` over HTTPS (required for Service Worker & camera access on mobile).

## 3. Installing MediTrace on an Android Phone

1. Open the hosted HTTPS URL (or `localhost` via USB port forwarding) in Chrome for Android.
2. Sign in once while online (or tap **Sync offline DB**) so IndexedDB caches the CDSCO alert ledger and the Service Worker caches `/tesseract/eng.traineddata.gz`.
3. Tap the browser menu (**⋮**) → **Add to Home screen / Install app**.
4. Turn on **Airplane Mode** and open MediTrace from the home screen — manual batch check, QR scanning, offline Tesseract OCR, and scan history all continue working locally.
