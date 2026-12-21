import hashlib
import json

import pytest

from scripts.check_static_snapshot import check_snapshot


def test_snapshot_verification_requires_matching_archive(tmp_path):
    api = tmp_path / "api/v1"
    api.mkdir(parents=True)
    dashboard = api / "dashboard-data.json"
    payload = {"items": [{"value": 42}]}
    dashboard.write_text(json.dumps(payload), encoding="utf-8")
    assert "no snapshot identifier" in check_snapshot(tmp_path)

    canonical = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    digest = hashlib.sha256(canonical).hexdigest()
    dashboard.write_text(json.dumps({**payload, "static_snapshot_id": f"sha256:{digest}", "static_snapshot_at": "2026-12-21T00:00:00Z"}), encoding="utf-8")
    with pytest.raises(ValueError, match="missing"):
        check_snapshot(tmp_path)

    archive_dir = tmp_path / "snapshots"
    archive_dir.mkdir()
    archive = archive_dir / f"{digest}.json"
    archive.write_bytes(canonical)
    assert "verified" in check_snapshot(tmp_path)
    archive.write_bytes(b"{}")
    with pytest.raises(ValueError, match="does not match"):
        check_snapshot(tmp_path)
    archive.write_bytes(canonical)
    dashboard.write_text(json.dumps({"items": [], "static_snapshot_id": f"sha256:{digest}"}), encoding="utf-8")
    with pytest.raises(ValueError, match="does not match"):
        check_snapshot(tmp_path)
    dashboard.write_text(json.dumps({"static_snapshot_id": "sha256:../other"}), encoding="utf-8")
    with pytest.raises(ValueError, match="Invalid"):
        check_snapshot(tmp_path)
