from __future__ import annotations

import secrets
import time
from typing import Any

# 内存态 P0 任务表（单机快速验证；后续可无缝换 SQLite / Postgres）
_JOBS: dict[str, dict[str, Any]] = {}


def create_sync_job(
    export_id: str,
    steam_id: str,
    showcase_mode: str,
    files: list[dict[str, Any]],
    summary_bbcode: str = "",
) -> dict[str, Any]:
    job_id = f"job_{secrets.token_hex(6)}"
    token = secrets.token_urlsafe(24)
    now = int(time.time())
    job = {
        "job_id": job_id,
        "token": token,
        "export_id": export_id,
        "steam_id": steam_id,
        "showcase_mode": showcase_mode,
        "status": "READY",
        "files": files,
        "summary_bbcode": summary_bbcode,
        "before_snapshot": None,
        "uploaded_item_ids": [],
        "message": "导出包已就绪，等待浏览器插件接管同步。",
        "created_at": now,
        "updated_at": now,
    }
    _JOBS[job_id] = job
    return job


def get_sync_job(job_id: str) -> dict[str, Any] | None:
    return _JOBS.get(job_id)


def update_sync_job(
    job_id: str,
    token: str,
    status: str | None = None,
    message: str | None = None,
    before_snapshot: dict[str, Any] | None = None,
    uploaded_item_id: str | None = None,
) -> dict[str, Any]:
    job = _JOBS.get(job_id)
    if not job:
        raise KeyError("同步任务不存在或已过期")
    if job["token"] != token:
        raise PermissionError("一次性任务令牌校验失败")

    if status:
        job["status"] = status
    if message is not None:
        job["message"] = message
    if before_snapshot is not None:
        job["before_snapshot"] = before_snapshot
    if uploaded_item_id and uploaded_item_id not in job["uploaded_item_ids"]:
        job["uploaded_item_ids"].append(uploaded_item_id)
    job["updated_at"] = int(time.time())
    return job
