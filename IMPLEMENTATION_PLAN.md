# MediTrace — implementation plan and architecture

## Current phase

Build a database-independent prototype. Dashboard and ledger responses come from `backend/data/mock_data.json`; they are temporary fictional demonstration data. FastAPI does not connect to MySQL, SQLite or PostgreSQL. No database tables, migrations or permanent records are created. The API boundary is centralized in the React client so later persistence can replace the mock provider.

## Architecture

- `frontend/`: React + Vite + Tailwind, role-specific views, QR/OCR workflows, charts, responsive layouts and IndexedDB cache.
- `frontend/src/services/api.js`: one HTTP client for auth, dashboard, verification and role operations; offline fallback reads from the separate mock provider.
- `backend/app/main.py`: FastAPI endpoints, demo JWT sessions, role checks, package HMAC signing and real rule-based alert/expiry/registry verification against the current JSON ledger.
- `backend/data/mock_data.json`: clearly labelled temporary demo accounts, dashboard metrics, stock, shipment, complaint and fictional alert examples.
- `scripts/`: PDF extraction and evaluation utilities. Extracted public alert rows must be staged for administrator review before publication.
- `DATABASE_REQUIREMENTS.md`: schema proposal only for manual MySQL Workbench work; it is not applied by the application.

## Verification flow

1. Read a signed `MEDTRACE:` package payload, a manually entered batch, or OCR text.
2. Resolve package/product details where supplied.
3. Validate HMAC signature when the payload carries one.
4. Check manufacturer demo records, exact alert matches, then bounded Levenshtein near matches.
5. Check expiry and present independent findings. QR alone never proves physical authenticity or safety.
6. For NOT LISTED, always show: “This batch was not found in the available alert database. This does not establish that the medicine is safe or approved.”

## Build sequence

1. Establish project setup, role login and API boundary.
2. Add the consumer verification vertical slice and alert matcher.
3. Add role views for retailer, wholesaler, manufacturer and admin, with working local actions and tables.
4. Add IndexedDB/PWA support and scan tools.
5. Add PDF extraction, review staging and database requirements documentation.

## Known boundary

No separate `problem_statement.pdf` was present in the supplied `references` directory during inspection. The team presentation and supplied monthly CDSCO PDFs are available. Their text and tables still need complete extraction and review before any extracted alerts are presented as official ledger data.

## Reference review

The team deck identifies the solution as “Last-Mile Recall: Offline Batch Check for Substandard Medicines” (FH-2 Health). It frames the key challenge as monthly PDF recall information, manual batch lookups, human error and weak rural connectivity. Its proposed core is offline batch-level verification, OCR-assisted label capture, CDSCO NSQ/spurious alert ingestion, exact/near/not-listed outcomes and automatic synchronization when connectivity returns. Later phases discuss digital signatures, RFID shipment tracking, tamper-evident audit, and possible Hyperledger Fabric integration. The prototype therefore uses explicit demo boundaries for HMAC package IDs and simulated RFID; it does not claim blockchain, real RFID or official alert sync.

The team deck also describes SQLite for offline storage and an Android-first UX. The current implementation uses browser IndexedDB for scan/alert caching because the updated database instructions require the app to stay independent of database services and reserve MySQL schema creation to the project owner. The separate `problem_statement.pdf` referenced in the initial folder tree was not present in `references`; no claims from that file were assumed.
