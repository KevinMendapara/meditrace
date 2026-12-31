"""Pydantic v2 request and response schemas for MediTrace API."""

from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    role: str | None = None
    unique_id: str | None = None
    access_code: str | None = Field(default=None, max_length=128)


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=2, max_length=160)
    role: str = "consumer"
    phone: str | None = None
    access_code: str | None = Field(default=None, max_length=128)


class VerifyRequest(BaseModel):
    qr_payload: str | None = None
    product_name: str | None = None
    manufacturer: str | None = None
    batch_number: str | None = None
    expiry_date: str | None = None
    serial_number: str | None = None
    ocr_text: str | None = None
    input_method: str = "manual"


class MedicineCreate(BaseModel):
    product_code: str = Field(min_length=2, max_length=80)
    name: str = Field(min_length=2, max_length=200)
    generic_name: str | None = None
    strength: str = Field(min_length=1, max_length=80)
    dosage_form: str = "Tablet"
    category: str = "General"
    storage_instructions: str | None = None
    official_info_summary: str | None = None
    contraindications: str | None = None
    warnings: str | None = None


class BatchCreate(BaseModel):
    medicine_id: int
    batch_number: str = Field(min_length=1, max_length=100)
    manufacture_date: date
    expiry_date: date
    quantity_manufactured: int = Field(gt=0)


class PackageIssueRequest(BaseModel):
    batch_id: int
    serial_number: str | None = Field(default=None, max_length=120)
    count: int = Field(default=1, ge=1, le=20)


class InventoryCreate(BaseModel):
    batch_id: int
    quantity_on_hand: int = Field(ge=0)
    reorder_level: int = Field(default=15, ge=0)
    unit_price: float | None = Field(default=None, ge=0)
    shelf_location: str | None = None


class InventoryUpdate(BaseModel):
    quantity_on_hand: int | None = Field(default=None, ge=0)
    reorder_level: int | None = Field(default=None, ge=0)
    unit_price: float | None = Field(default=None, ge=0)
    shelf_location: str | None = None


class QuarantineAction(BaseModel):
    action: str = Field(pattern="^(hold|release|dispose)$")
    quantity: int = Field(gt=0)
    reason: str = Field(min_length=3, max_length=500)


class SaleCreate(BaseModel):
    batch_id: int
    quantity: int = Field(gt=0)
    unit_price: float = Field(ge=0)
    invoice_no: str | None = None


class PurchaseCreate(BaseModel):
    wholesaler_id: int
    batch_id: int
    quantity: int = Field(gt=0)
    total_amount: float = Field(ge=0)
    invoice_no: str | None = None


class ShipmentCreate(BaseModel):
    to_retailer_id: int | None = None
    batch_id: int | None = None
    direction: str = "outgoing"
    cartons_expected: int = Field(gt=0)
    quantity_expected: int = Field(gt=0)
    origin_text: str | None = None
    destination_text: str | None = None
    seal_code: str | None = None
    notes: str | None = None


class ShipmentEventCreate(BaseModel):
    event_type: str = "handover"
    location_text: str | None = None
    quantity_observed: int | None = Field(default=None, ge=0)
    seal_status: str | None = None
    source: str = "manual"  # manual | simulated_rfid
    notes: str | None = None
    new_status: str | None = None


class RfidRegisterRequest(BaseModel):
    package_id: int | None = None
    batch_id: int | None = None
    tag_label: str = Field(min_length=3, max_length=64)
    raw_uid: str = Field(min_length=4, max_length=128)
    carton_code: str | None = None


class RfidSimulateScanRequest(BaseModel):
    tag_label: str
    location_text: str = "Warehouse Gate B"
    shipment_id: int | None = None


class ComplaintCreate(BaseModel):
    product_name: str = Field(min_length=2, max_length=200)
    batch_number: str = Field(min_length=1, max_length=120)
    category: str = "packaging_defect"
    severity: str = "medium"
    description: str = Field(min_length=5, max_length=2000)


class ComplaintUpdate(BaseModel):
    status: str = Field(pattern="^(received|triage|investigating|resolved|closed)$")
    resolution_notes: str | None = None


class RecallCreate(BaseModel):
    batch_id: int
    reason: str = Field(min_length=5, max_length=1000)
    severity: str = "critical"
    action_required: str | None = None


class RecallReviewRequest(BaseModel):
    approved: bool
    review_note: str | None = Field(default=None, max_length=1000)


class AlertReviewRequest(BaseModel):
    publication_status: str = Field(pattern="^(approved|rejected|staged|superseded)$")
    revision_note: str | None = None


class ManufacturerVerifyRequest(BaseModel):
    verification_status: str = Field(pattern="^(verified|rejected|suspended|pending)$")


class UserCreateAdmin(BaseModel):
    email: str
    password: str = Field(min_length=6)
    full_name: str
    role_code: str
    phone: str | None = None


class UserStatusUpdate(BaseModel):
    status: str = Field(pattern="^(active|suspended|pending)$")
    role_code: str | None = None


class QualityReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    batch_id: int
    report_type: str
    title: str
    file_name: str
    sha256_hash: str
    issued_by: str
    report_date: date
    test_result: str
    review_status: str
    summary: str | None = None
    extra: dict[str, Any] | None = None
