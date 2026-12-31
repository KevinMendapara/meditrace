"""Create the first non-demo admin after the production database is configured."""

from __future__ import annotations

import getpass
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND))

from sqlalchemy import func, select  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import Role, User  # noqa: E402
from app.seed import ensure_roles  # noqa: E402
from app.security import hash_password  # noqa: E402


def main() -> None:
    email = input("Initial admin email: ").strip().lower()
    name = input("Admin display name: ").strip()
    password = getpass.getpass("Initial admin password (12+ characters): ")
    if "@" not in email or not name or len(password) < 12:
        raise SystemExit("Provide a valid email, a name, and a password with at least 12 characters.")
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_roles(db)
        if db.execute(select(User.id).where(func.lower(User.email) == email)).scalar_one_or_none():
            raise SystemExit("That email already exists; no account was changed.")
        role = db.execute(select(Role).where(Role.code == "admin")).scalar_one()
        db.add(User(role_id=role.id, email=email, full_name=name, password_hash=hash_password(password), status="active", is_demo=False))
        db.commit()
    print(f"Created non-demo platform reviewer account for {email}.")


if __name__ == "__main__":
    main()
