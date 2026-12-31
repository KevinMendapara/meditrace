"""Copy all MediTrace SQLAlchemy tables from the local SQLite DB to an empty PostgreSQL DB.

Set SOURCE_DATABASE_URL (defaults to backend/meditrace.db) and DATABASE_URL to
the target PostgreSQL connection string. This never truncates or overwrites a
target containing application data.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND))

from sqlalchemy import create_engine, inspect, select, text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.pool import NullPool  # noqa: E402

from app.database import Base  # noqa: E402
import app.models  # noqa: F401,E402 - registers all model tables on Base.metadata


def main() -> None:
    source_url = os.getenv("SOURCE_DATABASE_URL", f"sqlite:///{(BACKEND / 'meditrace.db').as_posix()}")
    target_url = os.getenv("DATABASE_URL", "")
    if not target_url.startswith("postgresql"):
        raise SystemExit("DATABASE_URL must point to the PostgreSQL target.")
    source = create_engine(source_url, pool_pre_ping=True)
    target_url_obj = make_url(target_url)
    target_options = {"pool_pre_ping": True}
    if target_url_obj.port == 6543:
        target_options.update({"poolclass": NullPool, "connect_args": {"prepare_threshold": None}})
    else:
        target_options.update({"pool_size": 1, "max_overflow": 0})
    target = create_engine(target_url, **target_options)
    target_inspector = inspect(target)
    existing = set(target_inspector.get_table_names(schema="public"))
    app_table_names = {table.name for table in Base.metadata.sorted_tables}
    if existing & app_table_names:
        with target.connect() as conn:
            nonempty = [name for name in sorted(existing & app_table_names) if conn.execute(text(f'SELECT 1 FROM "{name}" LIMIT 1')).first()]
        if nonempty:
            raise SystemExit(f"Target contains application data; no rows copied. Non-empty tables: {', '.join(nonempty)}")

    Base.metadata.create_all(bind=target)
    with source.connect() as source_conn, target.begin() as target_conn:
        for table in Base.metadata.sorted_tables:
            if table.name not in inspect(source).get_table_names():
                raise SystemExit(f"Source SQLite database is missing required table {table.name!r}.")
            result = source_conn.execute(select(table))
            copied = 0
            while rows := result.mappings().fetchmany(1000):
                target_conn.execute(table.insert(), [dict(row) for row in rows])
                copied += len(rows)
            print(f"{table.name}: {copied} rows")
        preparer = target.dialect.identifier_preparer
        for table in Base.metadata.sorted_tables:
            for column in table.columns:
                if column.primary_key and column.autoincrement is not False and column.type.python_type is int:
                    q_table = preparer.quote(table.name)
                    q_column = preparer.quote(column.name)
                    target_conn.execute(text(
                        f"SELECT setval(pg_get_serial_sequence(:table_name, :column_name), "
                        f"GREATEST(COALESCE((SELECT MAX({q_column}) FROM {q_table}), 1), 1), "
                        f"EXISTS(SELECT 1 FROM {q_table}))"
                    ), {"table_name": table.name, "column_name": column.name})
    print("Migration complete. Verify the target before changing the deployed DATABASE_URL.")


if __name__ == "__main__":
    main()
