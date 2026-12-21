from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path


def check_snapshot(data_dir: Path) -> str:
    payload = json.loads((data_dir / "api/v1/dashboard-data.json").read_text(encoding="utf-8"))
    snapshot_id = payload.pop("static_snapshot_id", None)
    if snapshot_id is None:
        return "Legacy dashboard data has no snapshot identifier."
    if not isinstance(snapshot_id, str) or not re.fullmatch(r"sha256:[a-f0-9]{64}", snapshot_id):
        raise ValueError("Invalid dashboard snapshot identifier")

    payload.pop("static_snapshot_at", None)
    expected = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf-8")
    archive = data_dir / "snapshots" / f"{snapshot_id[7:]}.json"
    if not archive.is_file():
        raise ValueError(f"Dashboard snapshot archive is missing: {archive}")
    content = archive.read_bytes()
    if hashlib.sha256(content).hexdigest() != snapshot_id[7:] or content != expected:
        raise ValueError(f"Dashboard snapshot archive does not match dashboard data: {archive}")
    return f"Dashboard snapshot verified: {snapshot_id}"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("data_dir", nargs="?", type=Path, default=Path("public/data"))
    args = parser.parse_args()
    print(check_snapshot(args.data_dir))
