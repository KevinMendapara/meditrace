"""
Normalized relational SQLAlchemy models for MediTrace.

Compatible with SQLite (prototype) and PostgreSQL (production).
Covers all 22 core tables requested plus dataset_versions for delta sync.
"""

from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(String(255))
    permissions: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    users: Mapped[list[User]] = relationship(back_populates="role")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32))
    preferred_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)  # active, pending, suspended
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    role: Mapped[Role] = relationship(back_populates="users")
    manufacturer_profile: Mapped[Manufacturer | None] = relationship(back_populates="user", foreign_keys="Manufacturer.user_id")
    retailer_profile: Mapped[Retailer | None] = relationship(back_populates="user")
    wholesaler_profile: Mapped[Wholesaler | None] = relationship(back_populates="user")


class Manufacturer(Base):
    __tablename__ = "manufacturers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), unique=True)
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    registration_no: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    license_no: Mapped[str | None] = mapped_column(String(120))
    country: Mapped[str] = mapped_column(String(64), default="India", nullable=False)
    city: Mapped[str | None] = mapped_column(String(100))
    state: Mapped[str | None] = mapped_column(String(100))
    verification_status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)  # pending, verified, rejected, suspended
    verified_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user: Mapped[User | None] = relationship(back_populates="manufacturer_profile", foreign_keys=[user_id])
    medicines: Mapped[list[Medicine]] = relationship(back_populates="manufacturer")


class Medicine(Base):
    __tablename__ = "medicines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    manufacturer_id: Mapped[int] = mapped_column(ForeignKey("manufacturers.id", ondelete="RESTRICT"), nullable=False, index=True)
    product_code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    generic_name: Mapped[str | None] = mapped_column(String(200))
    strength: Mapped[str] = mapped_column(String(80), nullable=False)
    dosage_form: Mapped[str] = mapped_column(String(80), default="Tablet", nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="General", nullable=False)
    storage_instructions: Mapped[str | None] = mapped_column(Text)
    official_info_summary: Mapped[str | None] = mapped_column(Text)
    official_info_url: Mapped[str | None] = mapped_column(String(1024))
    contraindications: Mapped[str | None] = mapped_column(Text)
    warnings: Mapped[str | None] = mapped_column(Text)
    gtin: Mapped[str | None] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)  # draft, active, recalled, inactive
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    manufacturer: Mapped[Manufacturer] = relationship(back_populates="medicines")
    batches: Mapped[list[Batch]] = relationship(back_populates="medicine")


class Batch(Base):
    __tablename__ = "batches"
    __table_args__ = (
        UniqueConstraint("medicine_id", "batch_number", name="uq_medicine_batch_number"),
        CheckConstraint("quantity_manufactured > 0", name="ck_batch_qty_positive"),
        Index("idx_batch_number_norm", "batch_number_norm"),
        Index("idx_batch_expiry_status", "expiry_date", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    medicine_id: Mapped[int] = mapped_column(ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False, index=True)
    batch_number: Mapped[str] = mapped_column(String(100), nullable=False)
    batch_number_norm: Mapped[str] = mapped_column(String(100), nullable=False)
    manufacture_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date] = mapped_column(Date, nullable=False)
    quantity_manufactured: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)  # active, quarantined, recalled, expired
    source_record_ref: Mapped[str | None] = mapped_column(String(160))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    medicine: Mapped[Medicine] = relationship(back_populates="batches")
    packages: Mapped[list[Package]] = relationship(back_populates="batch")
    quality_reports: Mapped[list[QualityReport]] = relationship(back_populates="batch")


class Package(Base):
    __tablename__ = "packages"
    __table_args__ = (
        UniqueConstraint("batch_id", "serial_number", name="uq_batch_serial"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False, index=True)
    serial_number: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    identifier_hash: Mapped[str] = mapped_column(String(64), nullable=False)  # SHA-256 hex
    signature_key_id: Mapped[str] = mapped_column(String(80), nullable=False)
    signature_b64: Mapped[str] = mapped_column(Text, nullable=False)
    qr_payload: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="issued", nullable=False)  # issued, recalled, void
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    batch: Mapped[Batch] = relationship(back_populates="packages")
    rfid_tags: Mapped[list[RfidTag]] = relationship(back_populates="package")


class QualityReport(Base):
    __tablename__ = "quality_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False, index=True)
    report_type: Mapped[str] = mapped_column(String(32), default="lab_test", nullable=False)  # lab_test, certificate, other
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_path: Mapped[str | None] = mapped_column(String(500))
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    issued_by: Mapped[str] = mapped_column(String(200), nullable=False)
    report_date: Mapped[date] = mapped_column(Date, nullable=False)
    test_result: Mapped[str] = mapped_column(String(32), default="pass", nullable=False)  # pass, fail, pending
    summary: Mapped[str | None] = mapped_column(Text)
    review_status: Mapped[str] = mapped_column(String(24), default="approved", nullable=False)  # pending, approved, rejected
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    batch: Mapped[Batch] = relationship(back_populates="quality_reports")


class CdscoAlert(Base):
    __tablename__ = "cdsco_alerts"
    __table_args__ = (
        Index("idx_cdsco_batch_pub", "batch_number_norm", "publication_status"),
        Index("idx_cdsco_prod_mfr", "product_name_norm", "manufacturer_norm"),
        Index("idx_cdsco_month", "reporting_month"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    record_uid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    product_name_original: Mapped[str] = mapped_column(String(500), nullable=False)
    product_name_norm: Mapped[str] = mapped_column(String(500), nullable=False)
    manufacturer_original: Mapped[str | None] = mapped_column(String(500))
    manufacturer_norm: Mapped[str | None] = mapped_column(String(500))
    batch_number_original: Mapped[str] = mapped_column(String(120), nullable=False)
    batch_number_norm: Mapped[str] = mapped_column(String(120), nullable=False)
    manufacture_date_raw: Mapped[str | None] = mapped_column(String(80))
    manufacture_date: Mapped[date | None] = mapped_column(Date)
    expiry_date_raw: Mapped[str | None] = mapped_column(String(80))
    expiry_date: Mapped[date | None] = mapped_column(Date)
    alert_type: Mapped[str] = mapped_column(String(48), nullable=False)  # NSQ_CENTRAL, NSQ_STATE, SPURIOUS, REVISED_ALERT
    reason_for_failure: Mapped[str | None] = mapped_column(Text)
    reported_by: Mapped[str | None] = mapped_column(String(255))
    state_or_lab: Mapped[str | None] = mapped_column(String(160))
    firm_reply: Mapped[str | None] = mapped_column(Text)
    remarks: Mapped[str | None] = mapped_column(Text)
    reporting_month: Mapped[str] = mapped_column(String(16), nullable=False)  # YYYY-MM
    reporting_label: Mapped[str | None] = mapped_column(String(64))
    source_file: Mapped[str] = mapped_column(String(255), nullable=False)
    source_page: Mapped[int | None] = mapped_column(Integer)
    source_url: Mapped[str | None] = mapped_column(String(1024))
    source_kind: Mapped[str] = mapped_column(String(32), default="official_cdsco_pdf", nullable=False)
    is_revised: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_duplicate: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    revision_of_id: Mapped[int | None] = mapped_column(ForeignKey("cdsco_alerts.id", ondelete="SET NULL"))
    revision_note: Mapped[str | None] = mapped_column(Text)
    publication_status: Mapped[str] = mapped_column(String(24), default="staged", nullable=False)  # staged, approved, rejected, superseded
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Retailer(Base):
    __tablename__ = "retailers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), unique=True)
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    license_no: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(32))
    address_line: Mapped[str | None] = mapped_column(String(255))
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    state: Mapped[str] = mapped_column(String(100), default="Maharashtra", nullable=False)
    postal_code: Mapped[str | None] = mapped_column(String(20))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped[User | None] = relationship(back_populates="retailer_profile")


class Wholesaler(Base):
    __tablename__ = "wholesalers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), unique=True)
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    license_no: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    warehouse_code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(32))
    address_line: Mapped[str | None] = mapped_column(String(255))
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    state: Mapped[str] = mapped_column(String(100), default="Maharashtra", nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped[User | None] = relationship(back_populates="wholesaler_profile")


class Inventory(Base):
    __tablename__ = "inventory"
    __table_args__ = (
        UniqueConstraint("retailer_id", "batch_id", name="uq_retailer_batch"),
        CheckConstraint("quantity_on_hand >= 0", name="ck_inventory_qty_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    retailer_id: Mapped[int] = mapped_column(ForeignKey("retailers.id", ondelete="RESTRICT"), nullable=False, index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False, index=True)
    quantity_on_hand: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    reorder_level: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    unit_price: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    quarantine_status: Mapped[str] = mapped_column(String(24), default="clear", nullable=False)  # clear, held, released, disposed
    shelf_location: Mapped[str | None] = mapped_column(String(64))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    retailer: Mapped[Retailer] = relationship()
    batch: Mapped[Batch] = relationship()


class Purchase(Base):
    __tablename__ = "purchases"
    __table_args__ = (
        UniqueConstraint("wholesaler_id", "invoice_no", name="uq_wholesaler_invoice"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    retailer_id: Mapped[int] = mapped_column(ForeignKey("retailers.id", ondelete="RESTRICT"), nullable=False, index=True)
    wholesaler_id: Mapped[int] = mapped_column(ForeignKey("wholesalers.id", ondelete="RESTRICT"), nullable=False, index=True)
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), index=True)
    invoice_no: Mapped[str] = mapped_column(String(100), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="received", nullable=False)  # draft, received, cancelled
    purchased_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    retailer: Mapped[Retailer] = relationship()
    wholesaler: Mapped[Wholesaler] = relationship()
    batch: Mapped[Batch | None] = relationship()


class Sale(Base):
    __tablename__ = "sales"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_sale_qty_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    retailer_id: Mapped[int] = mapped_column(ForeignKey("retailers.id", ondelete="RESTRICT"), nullable=False, index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False, index=True)
    invoice_no: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="completed", nullable=False)  # completed, voided, returned
    sold_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    retailer: Mapped[Retailer] = relationship()
    batch: Mapped[Batch] = relationship()


class Shipment(Base):
    __tablename__ = "shipments"
    __table_args__ = (
        Index("idx_shipment_status_departed", "status", "departed_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shipment_code: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    from_wholesaler_id: Mapped[int] = mapped_column(ForeignKey("wholesalers.id", ondelete="RESTRICT"), nullable=False, index=True)
    to_retailer_id: Mapped[int | None] = mapped_column(ForeignKey("retailers.id", ondelete="SET NULL"), index=True)
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), index=True)
    direction: Mapped[str] = mapped_column(String(20), default="outgoing", nullable=False)  # incoming, outgoing
    cartons_expected: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    cartons_received: Mapped[int | None] = mapped_column(Integer)
    quantity_expected: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    quantity_received: Mapped[int | None] = mapped_column(Integer)
    discrepancy_flagged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    seal_code: Mapped[str | None] = mapped_column(String(100))
    seal_status: Mapped[str] = mapped_column(String(24), default="intact", nullable=False)  # intact, broken, exception, unknown
    status: Mapped[str] = mapped_column(String(24), default="in_transit", nullable=False)  # created, in_transit, delivered, exception, cancelled
    origin_text: Mapped[str | None] = mapped_column(String(160))
    destination_text: Mapped[str | None] = mapped_column(String(160))
    notes: Mapped[str | None] = mapped_column(Text)
    departed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    wholesaler: Mapped[Wholesaler] = relationship()
    retailer: Mapped[Retailer | None] = relationship()
    batch: Mapped[Batch | None] = relationship()
    events: Mapped[list[ShipmentEvent]] = relationship(back_populates="shipment", order_by="ShipmentEvent.event_at.desc()")


class ShipmentEvent(Base):
    __tablename__ = "shipment_events"
    __table_args__ = (
        Index("idx_shipment_event_time", "shipment_id", "event_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    shipment_id: Mapped[int] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False)  # created, dispatched, rfid_scan, handover, delivered, seal_check, discrepancy
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    location_text: Mapped[str | None] = mapped_column(String(255))
    quantity_observed: Mapped[int | None] = mapped_column(Integer)
    seal_status: Mapped[str | None] = mapped_column(String(32))
    source: Mapped[str] = mapped_column(String(24), default="manual", nullable=False)  # manual, simulated_rfid
    notes: Mapped[str | None] = mapped_column(Text)
    payload_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    event_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    shipment: Mapped[Shipment] = relationship(back_populates="events")


class RfidTag(Base):
    __tablename__ = "rfid_tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), index=True)
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="SET NULL"), index=True)
    tag_label: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)  # human-friendly demo label
    tag_uid_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    carton_code: Mapped[str | None] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)  # active, retired, revoked
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_location: Mapped[str | None] = mapped_column(String(160))
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    registered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    package: Mapped[Package | None] = relationship(back_populates="rfid_tags")
    batch: Mapped[Batch | None] = relationship()


class ScanHistory(Base):
    __tablename__ = "scan_history"
    __table_args__ = (
        Index("idx_scan_user_time", "user_id", "scanned_at"),
        Index("idx_scan_serial", "serial_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"))
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="SET NULL"))
    serial_number: Mapped[str | None] = mapped_column(String(120))
    batch_number_input: Mapped[str | None] = mapped_column(String(120))
    product_name_input: Mapped[str | None] = mapped_column(String(255))
    input_method: Mapped[str] = mapped_column(String(20), default="manual", nullable=False)  # qr, ocr, manual, upload
    manufacturer_status: Mapped[str] = mapped_column(String(48), nullable=False)
    alert_status: Mapped[str | None] = mapped_column(String(24))  # MATCH, NEAR MATCH, NOT LISTED, UNREADABLE
    expiry_status: Mapped[str] = mapped_column(String(24), default="unknown", nullable=False)  # valid, expired, unknown
    latency_ms: Mapped[float | None] = mapped_column(Numeric(10, 2))
    result_snapshot: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Complaint(Base):
    __tablename__ = "complaints"
    __table_args__ = (
        Index("idx_complaint_status_created", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    complaint_code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    reporter_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    manufacturer_id: Mapped[int | None] = mapped_column(ForeignKey("manufacturers.id", ondelete="SET NULL"), index=True)
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("batches.id", ondelete="SET NULL"))
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"))
    product_name: Mapped[str] = mapped_column(String(200), nullable=False)
    batch_number: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="packaging_defect", nullable=False)
    severity: Mapped[str] = mapped_column(String(24), default="medium", nullable=False)  # low, medium, high, critical
    description: Mapped[str] = mapped_column(Text, nullable=False)
    attachment_path: Mapped[str | None] = mapped_column(String(500))
    attachment_sha256: Mapped[str | None] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(24), default="received", nullable=False)  # received, triage, investigating, resolved, closed
    resolution_notes: Mapped[str | None] = mapped_column(Text)
    assigned_to: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Recall(Base):
    __tablename__ = "recalls"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    recall_code: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    manufacturer_id: Mapped[int] = mapped_column(ForeignKey("manufacturers.id", ondelete="RESTRICT"), nullable=False, index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False, index=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(24), default="critical", nullable=False)  # info, warning, critical
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)  # pending, active, rejected, closed
    action_required: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    manufacturer: Mapped[Manufacturer] = relationship()
    batch: Mapped[Batch] = relationship()


class QuarantineLog(Base):
    __tablename__ = "quarantine_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    inventory_id: Mapped[int] = mapped_column(ForeignKey("inventory.id", ondelete="RESTRICT"), nullable=False, index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False)
    retailer_id: Mapped[int] = mapped_column(ForeignKey("retailers.id", ondelete="RESTRICT"), nullable=False)
    action: Mapped[str] = mapped_column(String(24), nullable=False)  # hold, release, dispose
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(48), nullable=False)  # recall, expiry, low_stock, complaint, suspicious, system
    severity: Mapped[str] = mapped_column(String(20), default="info", nullable=False)  # info, warning, critical
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    resource_type: Mapped[str | None] = mapped_column(String(48))
    resource_id: Mapped[int | None] = mapped_column(Integer)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("idx_audit_occurred_actor", "occurred_at", "actor_user_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    actor_email: Mapped[str | None] = mapped_column(String(254))
    actor_role: Mapped[str | None] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(48), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(120))
    details: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    previous_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    event_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class DatasetVersion(Base):
    __tablename__ = "dataset_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    version_tag: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(String(255))
    alert_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    coverage_from: Mapped[str | None] = mapped_column(String(32))
    coverage_to: Mapped[str | None] = mapped_column(String(32))
    checksum_sha256: Mapped[str | None] = mapped_column(String(64))
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
