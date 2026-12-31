"""Back up or restore every object in a private Supabase Storage bucket.

Requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and optionally
SUPABASE_STORAGE_BUCKET in the process environment. Keep the output directory
encrypted and access-controlled: it can contain customer report attachments.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
from urllib.parse import quote

import httpx


def config() -> tuple[str, str, str]:
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    bucket = os.environ.get("SUPABASE_STORAGE_BUCKET", "meditrace-private")
    if not url or not key:
        raise SystemExit("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.")
    return url, key, bucket


def backup(destination: Path) -> None:
    url, key, bucket = config()
    headers = {"Authorization": f"Bearer {key}", "apikey": key}
    client = httpx.Client(timeout=60)
    files: list[dict[str, str | int]] = []

    def walk(prefix: str = "") -> None:
        offset = 0
        while True:
            response = client.post(
                f"{url}/storage/v1/object/list/{quote(bucket, safe='')}",
                headers={**headers, "Content-Type": "application/json"},
                json={"prefix": prefix, "limit": 100, "offset": offset, "sortBy": {"column": "name", "order": "asc"}},
            )
            response.raise_for_status()
            rows = response.json()
            for row in rows:
                name = row["name"]
                object_path = f"{prefix}/{name}" if prefix else name
                if row.get("id") is None:
                    walk(object_path)
                    continue
                content = client.get(
                    f"{url}/storage/v1/object/{quote(bucket, safe='')}/{quote(object_path, safe='/')}",
                    headers=headers,
                )
                content.raise_for_status()
                safe_rel = PurePosixPath(object_path)
                if safe_rel.is_absolute() or ".." in safe_rel.parts:
                    raise RuntimeError(f"Unsafe object path from Storage: {object_path}")
                out_path = destination.joinpath(*safe_rel.parts)
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(content.content)
                files.append({"path": object_path, "bytes": len(content.content), "sha256": hashlib.sha256(content.content).hexdigest()})
            if len(rows) < 100:
                break
            offset += len(rows)

    walk()
    (destination / "manifest.json").write_text(json.dumps({"bucket": bucket, "files": files}, indent=2), encoding="utf-8")
    print(f"Backed up {len(files)} objects to {destination}")


def restore(source: Path) -> None:
    url, key, bucket = config()
    manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("bucket") != bucket:
        raise SystemExit(f"Backup bucket is {manifest.get('bucket')!r}, configured bucket is {bucket!r}.")
    headers = {"Authorization": f"Bearer {key}", "apikey": key, "x-upsert": "true"}
    with httpx.Client(timeout=60) as client:
        for entry in manifest["files"]:
            rel = PurePosixPath(entry["path"])
            if rel.is_absolute() or ".." in rel.parts:
                raise SystemExit(f"Unsafe path in backup manifest: {rel}")
            data = source.joinpath(*rel.parts).read_bytes()
            if hashlib.sha256(data).hexdigest() != entry["sha256"]:
                raise SystemExit(f"Checksum mismatch; refusing to restore {rel}")
            response = client.post(
                f"{url}/storage/v1/object/{quote(bucket, safe='')}/{quote(str(rel), safe='/')}",
                content=data,
                headers={**headers, "Content-Type": "application/octet-stream"},
            )
            response.raise_for_status()
    print(f"Restored {len(manifest['files'])} objects into {bucket}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    b = sub.add_parser("backup")
    b.add_argument("destination", type=Path)
    r = sub.add_parser("restore")
    r.add_argument("source", type=Path)
    args = parser.parse_args()
    if args.action == "backup":
        backup(args.destination)
    else:
        restore(args.source)
