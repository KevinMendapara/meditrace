"""
Security utilities: bcrypt hashing, JWT auth, RBAC guards, Ed25519 digital
signatures for package identifiers, SHA-256 hashing, and tamper-evident
hash-chained audit logging.
"""

from __future__ import annotations

import base64
import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import (
    JWT_ALGORITHM,
    JWT_EXPIRE_MINUTES,
    JWT_SECRET,
    SIGNING_KEY_ID,
    SIGNING_KEY_PATH,
    SIGNING_KEY_PEM_B64,
)
from app.database import get_db
from app.models import AuditLog, User

bearer_scheme = HTTPBearer(auto_error=False)
GENESIS_HASH = "0" * 64


# ---------------------------------------------------------------------------
# Password hashing (bcrypt)
# ---------------------------------------------------------------------------

def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


# ---------------------------------------------------------------------------
# JWT tokens & RBAC dependencies
# ---------------------------------------------------------------------------

def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "name": user.full_name,
        "role": user.role.code,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    payload = decode_access_token(credentials.credentials)
    user_id = int(payload.get("sub", 0))
    user = db.get(User, user_id)
    if not user or user.status != "active":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account inactive or not found")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        return db.get(User, int(payload.get("sub", 0)))
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    def _guard(user: User = Depends(get_current_user)) -> User:
        if user.role.code not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role.code}' is not permitted to perform this action",
            )
        return user
    return _guard


# ---------------------------------------------------------------------------
# Ed25519 digital signatures for package QR payloads
# ---------------------------------------------------------------------------

def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + pad)


def _load_or_create_signing_key() -> Ed25519PrivateKey:
    if SIGNING_KEY_PEM_B64:
        try:
            raw = base64.b64decode(SIGNING_KEY_PEM_B64, validate=True)
            key = serialization.load_pem_private_key(raw, password=None)
        except (TypeError, ValueError) as exc:
            raise RuntimeError("MEDTRACE_SIGNING_KEY_PEM_B64 must be base64-encoded unencrypted PEM") from exc
        if not isinstance(key, Ed25519PrivateKey):
            raise RuntimeError("MEDTRACE_SIGNING_KEY_PEM_B64 must contain an Ed25519 private key")
        return key

    SIGNING_KEY_PATH.parent.mkdir(parents=True, exist_ok=True)
    if SIGNING_KEY_PATH.exists():
        raw = SIGNING_KEY_PATH.read_bytes()
        key = serialization.load_pem_private_key(raw, password=None)
        assert isinstance(key, Ed25519PrivateKey)
        return key
    key = Ed25519PrivateKey.generate()
    pem = key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    SIGNING_KEY_PATH.write_bytes(pem)
    try:
        SIGNING_KEY_PATH.chmod(0o600)
    except OSError:
        pass
    return key


_PRIVATE_KEY: Ed25519PrivateKey | None = None


def get_private_key() -> Ed25519PrivateKey:
    global _PRIVATE_KEY
    if _PRIVATE_KEY is None:
        _PRIVATE_KEY = _load_or_create_signing_key()
    return _PRIVATE_KEY


def get_public_key_info() -> dict[str, str]:
    pub: Ed25519PublicKey = get_private_key().public_key()
    raw_bytes = pub.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    pem = pub.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("ascii")
    return {
        "algorithm": "Ed25519",
        "key_id": SIGNING_KEY_ID,
        "public_key_b64": _b64url_encode(raw_bytes),
        "public_key_pem": pem,
    }


def sha256_hex(data: bytes | str) -> str:
    if isinstance(data, str):
        data = data.encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def sign_package_payload(payload_dict: dict[str, Any]) -> tuple[str, str, str, str]:
    """
    Returns (qr_payload, identifier_hash_hex, signature_b64, key_id).
    Format: MEDTRACE2:<base64url-json>.<base64url-ed25519-signature>
    """
    canonical = json.dumps(payload_dict, sort_keys=True, separators=(",", ":")).encode("utf-8")
    sig = get_private_key().sign(canonical)
    sig_b64 = _b64url_encode(sig)
    qr_payload = f"MEDTRACE2:{_b64url_encode(canonical)}.{sig_b64}"
    return qr_payload, sha256_hex(canonical), sig_b64, SIGNING_KEY_ID


def parse_and_verify_package_qr(raw: str) -> tuple[dict[str, Any] | None, bool | None, str]:
    """
    Parse a MEDTRACE2: QR payload and verify its Ed25519 signature.
    Returns (parsed_dict, signature_valid, method).
    """
    text = (raw or "").strip()
    if not text.startswith("MEDTRACE2:"):
        return None, None, "non_signed"
    try:
        body_part, sig_part = text[len("MEDTRACE2:"):].split(".", 1)
        canonical = _b64url_decode(body_part)
        sig_bytes = _b64url_decode(sig_part)
        payload = json.loads(canonical.decode("utf-8"))
        try:
            get_private_key().public_key().verify(sig_bytes, canonical)
            return payload, True, "ed25519"
        except InvalidSignature:
            return payload, False, "ed25519"
    except Exception:
        return None, False, "ed25519_malformed"


# ---------------------------------------------------------------------------
# Tamper-evident hash-chained audit logs (Hyperledger-extensible interface)
# ---------------------------------------------------------------------------

def _compute_audit_hash(
    previous_hash: str,
    action: str,
    resource_type: str,
    resource_id: str | None,
    actor_email: str | None,
    details: dict[str, Any],
    occurred_iso: str,
) -> str:
    canonical = json.dumps(
        {
            "prev": previous_hash,
            "action": action,
            "resource_type": resource_type,
            "resource_id": resource_id or "",
            "actor_email": actor_email or "",
            "details": details,
            "occurred_at": occurred_iso,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return sha256_hex(canonical)


def write_audit_log(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | int | None = None,
    actor: User | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    last = db.execute(select(AuditLog).order_by(AuditLog.id.desc()).limit(1)).scalar_one_or_none()
    prev_hash = last.event_hash if last else GENESIS_HASH
    occurred = datetime.now(timezone.utc)
    occurred_iso = occurred.strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    res_id_str = str(resource_id) if resource_id is not None else None
    det = details or {}
    actor_email = actor.email if actor else None
    event_hash = _compute_audit_hash(prev_hash, action, resource_type, res_id_str, actor_email, det, occurred_iso)
    entry = AuditLog(
        actor_user_id=actor.id if actor else None,
        actor_email=actor_email,
        actor_role=actor.role.code if actor else "system",
        action=action,
        resource_type=resource_type,
        resource_id=res_id_str,
        details={**det, "_occurred_iso": occurred_iso},
        previous_hash=prev_hash,
        event_hash=event_hash,
        occurred_at=occurred,
    )
    db.add(entry)
    db.flush()
    return entry


def verify_audit_chain(db: Session) -> dict[str, Any]:
    rows = db.execute(select(AuditLog).order_by(AuditLog.id.asc())).scalars().all()
    prev = GENESIS_HASH
    for idx, row in enumerate(rows):
        if row.previous_hash != prev:
            return {
                "valid": False,
                "checked": idx + 1,
                "total": len(rows),
                "broken_at_id": row.id,
                "reason": "previous_hash chain link mismatch",
            }
        details_copy = dict(row.details or {})
        occurred_iso = details_copy.pop("_occurred_iso", row.occurred_at.strftime("%Y-%m-%dT%H:%M:%S.%fZ"))
        expected = _compute_audit_hash(
            row.previous_hash, row.action, row.resource_type,
            row.resource_id, row.actor_email, details_copy, occurred_iso,
        )
        if row.event_hash != expected:
            return {
                "valid": False,
                "checked": idx + 1,
                "total": len(rows),
                "broken_at_id": row.id,
                "reason": "event_hash content digest mismatch",
            }
        prev = row.event_hash
    return {
        "valid": True,
        "checked": len(rows),
        "total": len(rows),
        "head_hash": prev,
        "storage_note": "SQLite/PostgreSQL tamper-evident SHA-256 hash chain (extensible to Hyperledger Fabric).",
    }
