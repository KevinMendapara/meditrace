# MediTrace

MediTrace is a pharmaceutical verification and supply-chain web app built for **INCURSION 2027 (Track FH-2 Health)** by **Team Legion of Latveria**.

It helps patients, pharmacies, distributors, and manufacturers check medicine batches against **CDSCO NSQ and spurious drug alerts**, verify package QR signatures, and track stock—even when offline.

> **Important:** A QR scan or record match only checks the available database. It does not prove that the physical medicine inside a pack is genuine or safe. A `NOT LISTED` result means the batch was not found in the loaded alert list, not that the medicine is approved or safe.

---

## Project Structure

```text
MediTrace/
├── backend/              # FastAPI server, SQLAlchemy models, Alembic migrations, pytest suite
├── frontend/             # React + Vite + Tailwind PWA, IndexedDB (Dexie), offline OCR
├── datasets/
│   ├── cdsco/            # 16 official CDSCO NSQ & spurious drug alert PDFs
│   └── processed/        # Extracted alerts in CSV, JSON, and SQLite
├── scripts/              # PDF extractor, QR test-pack generator, benchmark evaluator
├── qr-codes/             # Printable QR code test sheet (index.html + PNGs)
└── docs/                 # API & deployment guide
```

---

## What Each Role Can Do

- **Consumer:** Scan QR codes or medicine strip labels (offline OCR), search batch numbers, view purchased medicines with use-case & precaution popups, upload PDF medical reports, and listen to audio alerts in English, Hindi, or Marathi.
- **Retailer / Medical Shop:** Track medicine quality and quantity in stock, view expiry notifications, read shared patient medical reports, inspect government-approved CDSCO quality reports, and export CSVs.
- **Wholesaler / Distributor:** Manage incoming and outgoing shipments, log handovers, track tamper-evident seals and quantity discrepancies, manage warehouse stock, and test simulated RFID tag scans.
- **Manufacturer:** View production batches, manufacturing/expiry time periods, labour requirements, and government-verified lab reports with SHA-256 integrity hashes.

---

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, Lucide Icons, Recharts, ZXing (QR), QRCode.js, Tesseract.js (offline OCR), Dexie.js (IndexedDB), Service Worker (PWA)
- **Backend:** Python, FastAPI, SQLAlchemy (SQLite by default, PostgreSQL-ready), Alembic, PyJWT, bcrypt, Cryptography (Ed25519)
- **Data Processing:** pdfplumber, Pandas

---

## Local Setup

### 1. Backend (FastAPI)

```powershell
cd backend
pip install -r requirements.txt
Copy-Item ..\.env.example .env
uvicorn app.main:app --reload --port 8000
```

- API docs: `http://localhost:8000/docs`
- On first startup, the backend creates `meditrace.db`, generates a local Ed25519 signing key in `backend/.keys/`, and imports the extracted CDSCO alerts.

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

- Open `http://localhost:5173` in your browser.
- To test offline / airplane mode with the Service Worker:

```powershell
npm run build
npm run preview
```

---

## Login & Workspace Codes (Prototype)

In prototype mode, **any email and password** can be used to sign in. Partner domains require their workspace code:

| Role | Workspace Code |
|---|---|
| Consumer | *None required* |
| Retailer / Pharmacy | `MT-RET-2PhkDsqwV1e20i3a1hHh5MnV` |
| Wholesaler / Distributor | `MT-WHO-qnOH154oMG-sA8w1oJ8s1DNs` |
| Manufacturer | `MT-MFR-aZnicIEsRdn0p7d9uHKtrre-` |

---

## Useful Scripts & Tests

```powershell
# Re-extract alerts from the 16 CDSCO PDFs
python scripts/extract_cdsco.py

# Regenerate printable QR test codes (qr-codes/index.html)
python scripts/generate_demo_qr_codes.py

# Run verification benchmark evaluation
python scripts/evaluate_benchmark.py

# Run backend tests
cd backend
python -m pytest tests/test_meditrace.py -v
```

---

## Notes & Boundaries

- **Offline OCR:** English traineddata (`eng.traineddata.gz`) and Tesseract worker files are bundled locally in `frontend/public/tesseract/` so OCR works without internet.
- **Simulated Hardware:** RFID tag registrations and gate reads are simulated (`is_simulated = true`) and clearly marked in the UI.
- **More Details:** See [docs/API_AND_DEPLOYMENT.md](docs/API_AND_DEPLOYMENT.md) and [DATABASE_REQUIREMENTS.md](DATABASE_REQUIREMENTS.md).
