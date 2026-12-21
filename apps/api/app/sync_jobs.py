from __future__ import annotations

import json
import secrets
import time
from typing import Any

from sqlalchemy.orm import Session

from .models import SyncJobRecord


def _to_dict(rec: SyncJobRecord) -> dict[str, Any]:
    return {
        "job_id": rec.job_id,
        "token": rec.token,
        "export_id": rec.export_id,
        "steam_id": rec.steam_id,
        "showcase_mode": rec.showcase_mode,
        "status": rec.status,
        "files": json.loads(rec.files_json or "[]"),
        "summary_bbcode": rec.summary_bbcode or "",
        "before_snapshot": json.loads(rec.before_snapshot_json) if rec.before_snapshot_json else None,
        "uploaded_item_ids": json.loads(rec.uploaded_item_ids_json or "[]"),
        "message": rec.message or "",
        "created_at": rec.created_at,
        "updated_at": rec.updated_at,
    }


def create_sync_job(
    db: Session,
    export_id: str,
    steam_id: str,
    showcase_mode: str,
    files: list[dict[str, Any]],
    summary_bbcode: str = "",
) -> dict[str, Any]:
    now = int(time.time())
    rec = SyncJobRecord(
        job_id=f"job_{secrets.token_hex(6)}",
        token=secrets.token_urlsafe(24),
        export_id=export_id,
        steam_id=steam_id,
        showcase_mode=showcase_mode,
        status="READY",
        files_json=json.dumps(files, ensure_ascii=False),
        summary_bbcode=summary_bbcode,
        uploaded_item_ids_json="[]",
        message="导出包已就绪，等待浏览器插件接管同步。",
        created_at=now,
        updated_at=now,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _to_dict(rec)


def get_sync_job(db: Session, job_id: str) -> dict[str, Any] | None:
    rec = db.get(SyncJobRecord, job_id)
    return _to_dict(rec) if rec else None


def update_sync_job(
    db: Session,
    job_id: str,
    token: str,
    status: str | None = None,
    message: str | None = None,
    before_snapshot: dict[str, Any] | None = None,
    uploaded_item_id: str | None = None,
) -> dict[str, Any]:
    rec = db.get(SyncJobRecord, job_id)
    if not rec:
        raise KeyError("同步任务不存在或已过期")
    if rec.token != token:
        raise PermissionError("一次性任务令牌校验失败")

    if status:
        rec.status = status
    if message is not None:
        rec.message = message
    if before_snapshot is not None:
        rec.before_snapshot_json = json.dumps(before_snapshot, ensure_ascii=False)
    if uploaded_item_id:
        ids = json.loads(rec.uploaded_item_ids_json or "[]")
        if uploaded_item_id not in ids:
            ids.append(uploaded_item_id)
            rec.uploaded_item_ids_json = json.dumps(ids, ensure_ascii=False)
    rec.updated_at = int(time.time())
    db.commit()
    db.refresh(rec)
    return _to_dict(rec)
