# MediTrace — Pharmaceutical Verification & Supply Chain Management System

Built for **INCURSION 2027 · Track FH-2 Health** (*Last-Mile Recall: Offline Batch Check for Substandard Medicines*), Team **Legion of Latveria**.

> **Safety & Integrity Boundary:** QR verification alone **does not prove physical medicine authenticity or safety**. A `NOT LISTED` result means only that the batch was not found in the available alert database and **never** establishes that a medicine is safe or approved. RFID hardware reads are simulated. Fabric chaincode and a Gateway bridge are included for development; the blockchain is inactive until a Fabric network is started and credentials are configured.

---

## Key Features Implemented

### 1. Multi-Role Platform (JWT + Backend-Enforced RBAC)
- **Consumer:** Live camera QR/barcode scanning (ZXing), image upload, **100% offline Tesseract.js OCR**, manual batch lookup, Ed25519 signature verification, CDSCO alert matching, expiry alerts, supplied manufacturer product details/storage/warnings, scan history, complaint registration with image attachment, **multilingual UI & offline audio alerts** (English / हिन्दी / मराठी), and **airplane-mode offline verification**.
- **Retailer / Medical Shop:** Dashboard & analytics (Recharts), batch-wise stock inventory (add, edit, search, filter, low-stock & expiry notifications), sales & purchase recording, quarantine hold/release/dispose workflow with logs, quality reports & recall alerts, CSV export.
- **Wholesaler / Distributor:** Warehouse dashboard, incoming/outgoing shipment manifests, handover event logging, tamper-evident seal tracking, quantity discrepancy flagging, **simulated RFID tag registration & gate scans** (clearly labelled `SIMULATED`), batch distribution history.
- **Manufacturer / Company:** Medicine & batch registration, unique serialized package generation with **server-side Ed25519 digital signatures**, downloadable/printable QR codes (QRCode.js), lab CoA report upload with **SHA-256 integrity hashing**, consumer complaint queue & status updates, batch recall management (auto-quarantining retailer stock & triggering notifications).
- **Super Admin:** User & role management, manufacturer verification workflow, **CDSCO PDF upload & human-in-the-loop staging/approval**, suspicious activity monitoring, offline dataset version sync management, and **tamper-evident SHA-256 hash-chained audit logs** with live chain verification.

### 2. Real CDSCO Alert Data Pipeline (`scripts/extract_cdsco.py`)
- Extracted **591 unique real CDSCO NSQ & Spurious drug alerts** across **16 supplied PDFs (Nov 2024 – Jun 2025)** using `pdfplumber` and `pandas`.
- Handles multiline cells, carried-forward headers across continuation pages, wrapped batch numbers, preserved leading zeros, mixed date formats, duplicate PDF SHA-256 skipping, duplicate row flagging, and revised alert linking (`Revisealert May-2025.pdf`).
- Exports structured JSON, CSV, and standalone SQLite in `datasets/processed/`.
- 12 alerts from April 2025 remain in `staged` status for live Admin review/approval demonstration.

### 3. True Offline-First Architecture (PWA + IndexedDB + Local OCR)
- **Service Worker (`frontend/public/sw.js`)** caches app shell, bundles, and local `/tesseract/` assets for **Android installable PWA** support.
- **Tesseract.js OCR runs offline** using locally bundled `worker.min.js`, `tesseract-core-*.wasm.js`, and `eng.traineddata.gz` (~1.98 MB).
- **Dexie.js IndexedDB** caches approved CDSCO alerts, demo registry batches, active recalls, and dataset coverage metadata synced via `/api/sync/delta`.
- Offline verification engine implements exact matching, OCR confusable normalization (`O↔0`, `I/L↔1`, `S↔5`), bounded Levenshtein fuzzy matching, closed-set candidate scoring, expiry validation, and mandatory disclaimers.

### 4. Database Architecture (SQLite + PostgreSQL Compatible)
- Normalized **23 SQLAlchemy ORM tables** (`roles`, `users`, `manufacturers`, `medicines`, `batches`, `packages`, `quality_reports`, `cdsco_alerts`, `retailers`, `wholesalers`, `inventory`, `purchases`, `sales`, `shipments`, `shipment_events`, `rfid_tags`, `scan_history`, `complaints`, `recalls`, `quarantine_logs`, `notifications`, `audit_logs`, `dataset_versions`).
- Alembic migrations located in `backend/alembic/`.
- Full ER diagram and schema documentation in [DATABASE_REQUIREMENTS.md](DATABASE_REQUIREMENTS.md).

---

## Demo Login Credentials

All demo accounts use password **`demo123`**:

| Role | Email | Password |
|---|---|---|
| Consumer | `consumer@meditrace.demo` | `demo123` |
| Retailer / Medical Shop | `retailer@meditrace.demo` | `demo123` |
| Wholesaler / Distributor | `wholesaler@meditrace.demo` | `demo123` |
| Manufacturer | `manufacturer@meditrace.demo` | `demo123` |
| Super Admin | `admin@meditrace.demo` | `demo123` |

*(Additional demo users: `mfr2@meditrace.demo`, `mfr3@meditrace.demo`, `ret2@meditrace.demo`, `wh2@meditrace.demo` — password `demo123`.)*

---

## Quick Start (Local Development)

### 1. Backend (FastAPI + SQLite)
```powershell
cd backend
pip install -r requirements.txt
Copy-Item ..\.env.example .env
uvicorn app.main:app --reload --port 8000
```
- API Docs (Swagger UI): `http://localhost:8000/docs`
- First startup automatically creates tables, seeds the demo dataset (3 manufacturers, 5 retailers, 3 wholesalers, 30 medicines, 100 batches, 300 Ed25519-signed packages), generates a local server-side Ed25519 key in `backend/.keys/`, and imports the extracted CDSCO alerts.

### 2. Frontend (React + Vite + Tailwind PWA)
```powershell
cd frontend
npm install
npm run dev
```
- Web App: `http://localhost:5173`
- Production build (enables Service Worker for airplane-mode testing): `npm run build` then `npm run preview`

### 3. Optional Scripts
```powershell
# Re-extract CDSCO PDFs to CSV, JSON, and SQLite
python scripts/extract_cdsco.py

# Regenerate printable QR test pack (qr-codes/index.html + 8 PNGs)
python scripts/generate_demo_qr_codes.py

# Run live verification benchmark evaluation
python scripts/evaluate_benchmark.py
```

---

### Optional Hyperledger Fabric development network

The Fabric integration anchors an audit event ID and SHA-256 hash only. It does not send patient, user, medicine, or shipment details to the ledger. The local Fabric samples test network is for development and testing, not production deployment.

1. Install and start Docker Desktop, Git, Go, and Node.js 20 or newer. Clone the official `hyperledger/fabric-samples` repository alongside this project (or set `FABRIC_SAMPLES_PATH` to its location).
2. From the project root in Git Bash or WSL, run `bash fabric/start-network.sh`. This starts the sample network, creates `mychannel`, and deploys the `meditrace` Go chaincode.
3. Copy `fabric/gateway-bridge/.env.example` to `fabric/gateway-bridge/.env`. Generate a long random `MEDTRACE_FABRIC_BRIDGE_TOKEN`, put the same value in `backend/.env`, and check the certificate paths against the Fabric sample network generated on your machine.
4. In `fabric/gateway-bridge`, run `npm install` and `npm start`. Set `MEDTRACE_FABRIC_BRIDGE_URL=http://127.0.0.1:8091` and the shared token in `backend/.env`, then restart the FastAPI backend.
5. Sign in as an admin. The admin API provides `GET /api/admin/fabric/status`, `POST /api/admin/fabric/anchor/{audit_id}`, and `GET /api/admin/fabric/verify/{audit_id}`. These endpoints are also listed in Swagger at `/docs`.

Until the bridge and Fabric network are running, status reports disconnected and the anchor/verify endpoints return HTTP 503. Keep the bridge bound to localhost or another private network and do not expose its token or Fabric private key.

## Printable QR Code Test Pack

Open `qr-codes/index.html` in any browser to print or scan:
1. Valid Ed25519-signed manufacturer record (`CF25071`) — *Offline Demo Non-Listed Pack #1*
2. Tampered / invalid QR signature (security test)
3. Expired signed medicine (`CF24001-EXP`) — *Offline Demo Non-Listed Pack #2*
4. Real June 2025 CDSCO Spurious Alert (`24460967` — Cefixime Tablets IP / TAXIM-O 200) — *Offline Demo Listed Pack #1*
5. Real June 2025 CDSCO Central NSQ Alert (`1-3098` — Dextrose Injection I.P.) — *Offline Demo Listed Pack #2*
6. Active Manufacturer Recall (`PG25019-RCL`)
7. Repeated serial anti-cloning test QR (scan 3 times to trigger anomaly flag)
8. Unlisted clean demo batch — *Offline Demo Non-Listed Pack #3*

---

## Implemented vs Simulated / Future Extensions

| Component | Status | Notes |
|---|---|---|
| SQLite + SQLAlchemy 2.0 ORM | **Implemented** | Switch to PostgreSQL via `DATABASE_URL` |
| Alembic Migrations | **Implemented** | `backend/alembic/versions/001_initial_schema.py` |
| JWT Auth + bcrypt + RBAC | **Implemented** | Backend-enforced across all 5 roles |
| Ed25519 Package QR Signing | **Implemented** | Private key strictly server-side; public key at `/api/public-key` |
| SHA-256 Report & Audit Hash Chain | **Implemented** | Live verification at `/api/admin/audit-verify` |
| CDSCO PDF Extraction Pipeline | **Implemented** | 591 unique real records extracted from 16 PDFs |
| Offline PWA + IndexedDB + Local OCR | **Implemented** | Bundled `eng.traineddata.gz` + `worker.min.js` + Dexie.js |
| Multilingual Audio Alerts (EN/HI/MR) | **Implemented** | Web Speech API (device TTS voices required offline) |
| UHF RFID Reader Hardware | **Simulated** | Clearly labelled `SIMULATED` in UI & DB `is_simulated=true` |
| Hyperledger Fabric Blockchain | **Development integration added** | Go chaincode stores audit IDs and hashes; Node Gateway bridge and admin-only API; requires an active Fabric network and credentials |

---

## Testing & Verification

```powershell
cd backend
python -m pytest tests/test_meditrace.py -v
```
See `docs/API_AND_DEPLOYMENT.md` for API endpoint summary, PostgreSQL setup, and Android PWA installation instructions.
