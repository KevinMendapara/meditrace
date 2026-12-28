# MediTrace database requirements (documentation only)

**For manual MySQL Workbench design.** This document proposes a schema for `meditrace_db`; it is not SQL and has not created a database, table, migration, or record. The current prototype uses temporary JSON only. Review and adjust this design before implementation.

## Conventions

MySQL 8 / InnoDB, `utf8mb4`, UTC timestamps, integer surrogate keys (`BIGINT UNSIGNED`) unless a public identifier is useful, `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, and `deleted_at DATETIME(3) NULL` only where soft deletion is appropriate. Use `DECIMAL`, not floating-point, for money. Never store passwords in plain text; store an Argon2id/bcrypt encoded hash. Preserve batch identifiers as `VARCHAR`, including leading zeroes. Store raw source label values beside normalized comparison values where needed.

## Proposed tables and columns

Columns below show recommended MySQL types. `PK` and `FK` mark keys; `UQ` means unique. Add common timestamps to mutable business tables and `created_at` to event/ledger tables.

| Table | Purpose and recommended columns |
|---|---|
| `roles` | Permission groups. `id BIGINT PK`; `code VARCHAR(32) UQ` (consumer, retailer, wholesaler, manufacturer, admin); `display_name VARCHAR(80)`; `is_active BOOLEAN`. |
| `users` | Login identity. `id BIGINT PK`; `role_id BIGINT FK roles.id`; `email VARCHAR(254) UQ`; `password_hash VARCHAR(255)`; `full_name VARCHAR(160)`; `phone VARCHAR(32) NULL`; `status ENUM('pending','active','suspended')`; `last_login_at DATETIME(3) NULL`. |
| `manufacturers` | Verified company account/profile. `id BIGINT PK`; `user_id BIGINT FK users.id`; `legal_name VARCHAR(200)`; `registration_no VARCHAR(120) UQ`; `country CHAR(2)`; `verification_status ENUM('pending','verified','rejected','suspended')`; `verified_by BIGINT NULL FK users.id`; `verified_at DATETIME(3) NULL`. |
| `medicines` | Product identity and supplied official information. `id BIGINT PK`; `manufacturer_id BIGINT FK`; `product_code VARCHAR(80) UQ`; `name VARCHAR(200)`; `generic_name VARCHAR(200) NULL`; `strength VARCHAR(80)`; `dosage_form VARCHAR(80)`; `storage_instructions TEXT NULL`; `official_info_url VARCHAR(2048) NULL`; `contraindications TEXT NULL`; `warnings TEXT NULL`; `status ENUM('draft','active','recalled','inactive')`. |
| `batches` | Manufactured lot. `id BIGINT PK`; `medicine_id BIGINT FK`; `batch_number VARCHAR(100)`; `manufacture_date DATE`; `expiry_date DATE`; `quantity_manufactured BIGINT UNSIGNED`; `status ENUM('active','quarantined','recalled','expired')`; `source_record_ref VARCHAR(160) NULL`; `UNIQUE(medicine_id,batch_number)`. |
| `packages` | Serialized pack identity. `id BIGINT PK`; `batch_id BIGINT FK`; `serial_number VARCHAR(120) UQ`; `identifier_hash BINARY(32)`; `signature_key_id VARCHAR(80)`; `signature VARBINARY(512)`; `issued_at DATETIME(3)`; `status ENUM('issued','recalled','void')`; `UNIQUE(batch_id,serial_number)`. Keep private signing keys outside the database and frontend. |
| `quality_reports` | Lab report/certificate metadata and file integrity. `id BIGINT PK`; `batch_id BIGINT FK`; `report_type ENUM('lab_test','certificate','other')`; `file_name VARCHAR(255)`; `storage_key VARCHAR(500)`; `sha256 BINARY(32)`; `issued_by VARCHAR(200)`; `report_date DATE`; `review_status ENUM('pending','approved','rejected')`; `reviewed_by BIGINT NULL FK users.id`. |
| `cdsco_alerts` | Curated government quality-alert ledger. `id BIGINT PK`; `product_name_original VARCHAR(255)`; `product_name_norm VARCHAR(255)`; `manufacturer_original VARCHAR(255) NULL`; `manufacturer_norm VARCHAR(255) NULL`; `batch_number_original VARCHAR(120)`; `batch_number_norm VARCHAR(120)`; `expiry_date DATE NULL`; `alert_type VARCHAR(80)`; `reporting_month DATE`; `source_title VARCHAR(255)`; `source_url VARCHAR(2048) NULL`; `source_file VARCHAR(500)`; `source_page SMALLINT UNSIGNED`; `revision_of BIGINT NULL FK cdsco_alerts.id`; `publication_status ENUM('staged','approved','rejected','superseded')`; `approved_by BIGINT NULL FK users.id`; `approved_at DATETIME(3) NULL`. Never update source transcription silently; retain revision history. |
| `retailers` | Retailer/medical-shop profile. `id BIGINT PK`; `user_id BIGINT FK users.id UQ`; `legal_name VARCHAR(200)`; `license_no VARCHAR(120) UQ`; `address_line VARCHAR(255)`; `city VARCHAR(100)`; `region VARCHAR(100)`; `postal_code VARCHAR(20)`. |
| `wholesalers` | Distributor profile. `id BIGINT PK`; `user_id BIGINT FK users.id UQ`; `legal_name VARCHAR(200)`; `license_no VARCHAR(120) UQ`; `warehouse_code VARCHAR(80) UQ`; `address_line VARCHAR(255)`; `city VARCHAR(100)`; `region VARCHAR(100)`. |
| `inventory` | Batch-level shop stock. `id BIGINT PK`; `retailer_id BIGINT FK`; `batch_id BIGINT FK`; `quantity_on_hand BIGINT`; `reorder_level BIGINT UNSIGNED`; `quarantine_status ENUM('clear','held','released','disposed')`; `updated_at DATETIME(3)`; `UNIQUE(retailer_id,batch_id)`. Quantity cannot be negative. |
| `purchases` | Retail/wholesale receiving records. `id BIGINT PK`; `retailer_id BIGINT FK`; `wholesaler_id BIGINT FK`; `invoice_no VARCHAR(100)`; `purchased_at DATETIME(3)`; `status ENUM('draft','received','cancelled')`; `total_amount DECIMAL(14,2) NULL`; `UNIQUE(wholesaler_id,invoice_no)`. |
| `sales` | Retail sales and stock movement. `id BIGINT PK`; `retailer_id BIGINT FK`; `batch_id BIGINT FK`; `invoice_no VARCHAR(100)`; `quantity BIGINT UNSIGNED`; `unit_price DECIMAL(12,2) NULL`; `sold_at DATETIME(3)`; `status ENUM('completed','voided','returned')`. Store only required/consented customer data; no consumer identity is needed for aggregate sales. |
| `shipments` | Batch distribution movement. `id BIGINT PK`; `shipment_code VARCHAR(100) UQ`; `from_wholesaler_id BIGINT FK`; `to_retailer_id BIGINT NULL FK`; `status ENUM('created','in_transit','delivered','exception','cancelled')`; `seal_code_hash BINARY(32) NULL`; `seal_status ENUM('unknown','intact','broken','exception')`; `departed_at DATETIME(3) NULL`; `delivered_at DATETIME(3) NULL`. |
| `shipment_events` | Append-only shipment handovers. `id BIGINT PK`; `shipment_id BIGINT FK`; `event_type VARCHAR(48)`; `event_at DATETIME(3)`; `actor_user_id BIGINT FK users.id`; `location_text VARCHAR(255) NULL`; `quantity BIGINT UNSIGNED NULL`; `seal_status VARCHAR(32) NULL`; `source ENUM('manual','simulated_rfid','device')`; `payload_sha256 BINARY(32)`. |
| `rfid_tags` | Tag-to-package mapping. `id BIGINT PK`; `package_id BIGINT FK`; `tag_uid_hash BINARY(32) UQ`; `status ENUM('active','retired','revoked')`; `registered_at DATETIME(3)`; `last_seen_at DATETIME(3) NULL`. Never expose raw tag UIDs in public APIs. |
| `scan_history` | Verification attempt history. `id BIGINT PK`; `user_id BIGINT NULL FK`; `package_id BIGINT NULL FK`; `batch_id BIGINT NULL FK`; `input_method ENUM('qr','ocr','manual')`; `manufacturer_status VARCHAR(40)`; `alert_status ENUM('MATCH','NEAR_MATCH','NOT_LISTED','UNREADABLE')`; `expiry_status ENUM('valid','expired','unknown')`; `scanned_at DATETIME(3)`; `device_id_hash BINARY(32) NULL`; `result_snapshot JSON`. Avoid storing raw consumer photos by default. |
| `complaints` | Consumer/partner quality issue report. `id BIGINT PK`; `reporter_user_id BIGINT NULL FK users.id`; `batch_id BIGINT NULL FK`; `package_id BIGINT NULL FK`; `category VARCHAR(80)`; `description TEXT`; `attachment_key VARCHAR(500) NULL`; `status ENUM('received','triage','investigating','resolved','closed')`; `assigned_to BIGINT NULL FK users.id`; `created_at DATETIME(3)`; `resolved_at DATETIME(3) NULL`. Validate uploads and apply retention limits. |
| `recalls` | Manufacturer recall/hold. `id BIGINT PK`; `manufacturer_id BIGINT FK`; `batch_id BIGINT FK`; `recall_code VARCHAR(100) UQ`; `reason TEXT`; `severity ENUM('info','warning','critical')`; `status ENUM('draft','active','closed')`; `issued_at DATETIME(3)`; `closed_at DATETIME(3) NULL`; `created_by BIGINT FK users.id`. |
| `quarantine_logs` | Stock hold/release actions. `id BIGINT PK`; `inventory_id BIGINT FK`; `batch_id BIGINT FK`; `retailer_id BIGINT FK`; `action ENUM('hold','release','dispose')`; `quantity BIGINT UNSIGNED`; `reason VARCHAR(500)`; `actor_user_id BIGINT FK users.id`; `created_at DATETIME(3)`. |
| `notifications` | User-visible alert/action delivery state. `id BIGINT PK`; `user_id BIGINT FK`; `kind VARCHAR(48)`; `title VARCHAR(200)`; `body TEXT`; `resource_type VARCHAR(48) NULL`; `resource_id BIGINT NULL`; `read_at DATETIME(3) NULL`; `created_at DATETIME(3)`. |
| `audit_logs` | Tamper-evident security/business event chain. `id BIGINT PK`; `actor_user_id BIGINT NULL FK`; `action VARCHAR(80)`; `resource_type VARCHAR(48)`; `resource_id VARCHAR(100)`; `occurred_at DATETIME(3)`; `request_id BINARY(16)`; `details JSON`; `previous_hash BINARY(32) NULL`; `event_hash BINARY(32)`. Restrict app role to INSERT/SELECT; no ordinary update/delete. Hash-chain alone does not prevent privileged DBA changes; periodically anchor signed digests externally. |

## Relationships (ER diagram)

```mermaid
erDiagram
  roles ||--o{ users : grants
  users ||--o| manufacturers : represents
  users ||--o| retailers : represents
  users ||--o| wholesalers : represents
  manufacturers ||--o{ medicines : registers
  medicines ||--o{ batches : produces
  batches ||--o{ packages : serializes
  batches ||--o{ quality_reports : supports
  batches ||--o{ inventory : stocked_as
  retailers ||--o{ inventory : holds
  wholesalers ||--o{ shipments : sends
  retailers ||--o{ shipments : receives
  shipments ||--o{ shipment_events : records
  packages ||--o{ rfid_tags : tagged_by
  batches ||--o{ sales : sold_as
  retailers ||--o{ sales : records
  batches ||--o{ scan_history : checked_as
  packages ||--o{ scan_history : checked_as
  users ||--o{ scan_history : initiates
  batches ||--o{ complaints : concerns
  users ||--o{ complaints : reports
  manufacturers ||--o{ recalls : issues
  batches ||--o{ recalls : covers
  inventory ||--o{ quarantine_logs : actions
  batches ||--o{ cdsco_alerts : may_match
  users ||--o{ notifications : receives
  users ||--o{ audit_logs : performs
  cdsco_alerts ||--o{ cdsco_alerts : revises
```

`purchases` should gain a `purchase_items` child table before real multi-line invoices are stored; each item references batch and quantity. This is a recommended normalization follow-up, not an omitted hidden table requirement.

## Constraints and indexes

- Enforce `expiry_date >= manufacture_date`, `quantity >= 0`, `quantity_manufactured > 0`, `quantity > 0` for sales/shipment items, and `approved_at` only when alert publication is approved.
- Use `ON DELETE RESTRICT` for manufacturer/product/batch/alert/audit history; use `ON DELETE CASCADE` only for dependent drafts that are safe to remove. Prefer status changes for regulated records.
- Unique constraints: user email, role code, product code, `(medicine_id,batch_number)`, package serial, retailer/wholesaler license number, warehouse code, shipment code, recall code, hashed RFID UID.
- Index `users(role_id,status)`, `batches(medicine_id,batch_number)`, `batches(expiry_date,status)`, `packages(serial_number)`, `inventory(retailer_id,batch_id)`, `shipments(status,departed_at)`, `shipment_events(shipment_id,event_at)`, `scan_history(user_id,scanned_at)`, `complaints(status,created_at)`, `cdsco_alerts(batch_number_norm,publication_status)`, `cdsco_alerts(product_name_norm,manufacturer_norm)`, and `audit_logs(occurred_at,actor_user_id)`.
- Add a FULLTEXT index only if reviewed search benchmarks justify it. Alert matching still needs normalized batch exact match and bounded fuzzy candidate logic in application code.
- Scope authorization by role and tenant/company IDs in every query. Use parameterized SQL/ORM binds, least-privilege DB accounts, TLS, encrypted backups, upload MIME/size checks and audit all privileged writes.

## Sample-data requirements

For development/demo seed data after the owner creates the schema: 5 roles; one admin and one demo user for each role; 3 fictional manufacturers; 30 clearly fictional products; 100 fictional batches; 300 unique package serials; 5 retailers; 3 wholesalers; sample inventory/purchase/sales/shipment movements, quality reports, complaints, quarantine events, notifications and audit events. Keep the fictional seed dataset marked `demo`; do not label it CDSCO. Curated CDSCO records must come from supplied PDFs, preserve exact source batch strings, page and file, be reviewed by an admin, and carry a publication decision. Never invent alert records.

## API endpoint to table mapping (future integration)

| Endpoint | Role | Tables read | Tables written |
|---|---|---|---|
| `POST /api/auth/login`, `GET /api/me` | public/authenticated | `users`, `roles` | `users.last_login_at`, `audit_logs` |
| `GET /api/dashboard/{role}` | role scoped | role-related tables, `notifications`, `scan_history` | — |
| `GET /api/medicines` | authenticated | `medicines`, `manufacturers`, `batches` | — |
| `POST /api/verify` | authenticated | `packages`, `batches`, `medicines`, `manufacturers`, approved `cdsco_alerts`, recent `scan_history` | `scan_history`, `audit_logs` |
| `POST /api/manufacturer/products` | manufacturer/admin | `manufacturers` | `medicines`, `audit_logs` |
| `POST /api/manufacturer/batches` | manufacturer/admin | `medicines`, `manufacturers` | `batches`, `audit_logs` |
| `POST /api/manufacturer/packages` | manufacturer/admin | `batches` | `packages`, `audit_logs` |
| `GET/POST /api/retailer/inventory` | retailer/admin | `inventory`, `batches`, `medicines` | `inventory`, `quarantine_logs`, `audit_logs` |
| `POST /api/retailer/purchases`, `POST /api/retailer/sales` | retailer/admin | `inventory`, `batches` | `purchases`, `sales`, `inventory`, `audit_logs` |
| `GET/POST /api/shipments`, `POST /api/shipments/{id}/events` | wholesaler/retailer/admin | `shipments`, `shipment_events`, `batches` | `shipments`, `shipment_events`, `audit_logs` |
| `POST /api/complaints`, `PATCH /api/complaints/{id}` | consumer/manufacturer/admin | `batches`, `packages`, `complaints` | `complaints`, `notifications`, `audit_logs` |
| `POST /api/admin/cdsco/import`, `POST /api/admin/cdsco/{id}/review` | admin | `cdsco_alerts` | staged/approved `cdsco_alerts`, `audit_logs` |
| `POST /api/admin/manufacturers/{id}/review`, `/api/admin/users` | admin | `users`, `manufacturers`, `roles` | `users`, `manufacturers`, `audit_logs` |
| `GET /api/admin/audit`, `GET /api/admin/sync` | admin | `audit_logs`, `cdsco_alerts` | — |

Endpoint names beyond currently implemented prototype routes are recommendations for the later database integration phase.
