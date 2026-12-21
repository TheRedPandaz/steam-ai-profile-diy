from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import CommunityThemeRecord, ThemeLike, User

PROJECT_ROOT = Path(__file__).resolve().parents[3]
THEMES_DIR = PROJECT_ROOT / "themes"
OFFICIAL_FILE = THEMES_DIR / "official-themes.json"
COMMUNITY_DIR = THEMES_DIR / "community"
COMMUNITY_DIR.mkdir(parents=True, exist_ok=True)


def _slugify(raw: str) -> str:
    slug = re.sub(r"[^a-z0-9-]+", "-", raw.lower()).strip("-")
    return slug or f"theme-{int(time.time())}"


def _load_file_themes() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if OFFICIAL_FILE.is_file():
        try:
            for t in json.loads(OFFICIAL_FILE.read_text(encoding="utf-8")):
                t["source"] = "official"
                t.setdefault("likes_count", 0)
                items.append(t)
        except Exception:
            pass
    for path in sorted(COMMUNITY_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            t = json.loads(path.read_text(encoding="utf-8"))
            t["source"] = "community"
            t.setdefault("likes_count", 0)
            items.append(t)
        except Exception:
            continue
    return items


def list_all_themes(
    db: Session | None = None,
    tag: str | None = None,
    query: str | None = None,
    current_user_id: int | None = None,
) -> list[dict[str, Any]]:
    merged_map: dict[str, dict[str, Any]] = {}
    for item in _load_file_themes():
        merged_map[item["id"]] = item

    liked_ids: set[str] = set()
    if db is not None:
        # 合并数据库中发布的社区主题
        rows = db.scalars(
            select(CommunityThemeRecord)
            .where(CommunityThemeRecord.status == "published")
            .order_by(CommunityThemeRecord.created_at.desc())
        ).all()
        for r in rows:
            data = json.loads(r.payload_json)
            data["id"] = r.id
            data["source"] = "community"
            data["author_user_id"] = r.author_user_id
            data["likes_count"] = r.likes_count
            merged_map[r.id] = data

        # 统计官方主题的点赞数
        like_counts = db.execute(
            select(ThemeLike.theme_id, func.count(ThemeLike.user_id)).group_by(ThemeLike.theme_id)
        ).all()
        for tid, cnt in like_counts:
            if tid in merged_map:
                merged_map[tid]["likes_count"] = int(cnt)

        if current_user_id is not None:
            liked_ids = set(
                db.scalars(select(ThemeLike.theme_id).where(ThemeLike.user_id == current_user_id)).all()
            )

    items = list(merged_map.values())
    for it in items:
        it["liked_by_me"] = it["id"] in liked_ids

    if tag and tag != "全部":
        items = [t for t in items if tag in (t.get("tags") or [])]

    if query and query.strip():
        q = query.strip().lower()
        items = [
            t
            for t in items
            if q in str(t.get("name", "")).lower()
            or q in str(t.get("description", "")).lower()
            or q in str(t.get("author", "")).lower()
            or any(q in str(tg).lower() for tg in (t.get("tags") or []))
        ]

    return items


def get_theme_by_id(theme_id: str, db: Session | None = None) -> dict[str, Any] | None:
    for item in list_all_themes(db=db):
        if item.get("id") == theme_id:
            return item
    return None


def save_community_theme(
    payload: dict[str, Any],
    db: Session | None = None,
    author_user: User | None = None,
) -> dict[str, Any]:
    """同时写入数据库（线上社区）与 themes/community/<id>.json（支持 Git PR 共享）。"""
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("主题名称不能为空")

    raw_id = str(payload.get("id") or "").strip() or name
    theme_id = _slugify(raw_id)
    official_ids = {t.get("id") for t in _load_file_themes() if t.get("source") == "official"}
    if theme_id in official_ids:
        theme_id = f"{theme_id}-{int(time.time()) % 10000}"

    showcase = payload.get("showcase") or {}
    style = payload.get("style") or {}
    bio = payload.get("bio") or {}
    author_name = (
        author_user.username
        if author_user is not None
        else str(payload.get("author") or "Community Creator").strip()
    )

    normalized = {
        "id": theme_id,
        "name": name,
        "author": author_name,
        "author_user_id": author_user.id if author_user else None,
        "description": str(payload.get("description") or "由社区创作者分享的 Steam 个人资料主题配方。").strip(),
        "tags": [str(t).strip() for t in (payload.get("tags") or ["社区分享"]) if str(t).strip()][:6],
        "recommended_steam_items": payload.get("recommended_steam_items")
        or {
            "special_profile": "可选：Dying Light 2 透明资料包",
            "background_hint": "可搭配任意相近色系 Steam 背景",
        },
        "showcase": {
            "mode": "artwork_dual" if showcase.get("mode") == "artwork_dual" else "featured",
            "blend_mode": "transparent" if showcase.get("blend_mode") == "transparent" else "baked",
            "height": max(320, min(2000, int(showcase.get("height", 820)))),
            "export_format": "gif" if showcase.get("export_format") == "gif" else "png",
            "add_particles": bool(showcase.get("add_particles", True)),
            "patch_hex21": bool(showcase.get("patch_hex21", False)),
        },
        "style": {
            "preset_id": str(style.get("preset_id") or "nebula-violet"),
            "background_url": str(style.get("background_url") or ""),
            "css_gradient": str(
                style.get("css_gradient")
                or "radial-gradient(circle at 20% 35%, rgba(16,185,129,0.55), transparent 45%), radial-gradient(circle at 78% 60%, rgba(192,38,211,0.6), transparent 50%), #07050f"
            ),
            "accent_color": str(style.get("accent_color") or "#a855f7"),
            "secondary_color": str(style.get("secondary_color") or "#10b981"),
            "is_transparent_theme": bool(style.get("is_transparent_theme", True)),
            "light_wrap": max(0.0, min(0.6, float(style.get("light_wrap", 0.28)))),
            "color_match": max(0.0, min(0.45, float(style.get("color_match", 0.18)))),
            "fg_scale": max(0.4, min(1.8, float(style.get("fg_scale", 1.0)))),
            "fg_offset_x": max(-250, min(250, int(style.get("fg_offset_x", 0)))),
            "fg_offset_y": max(-250, min(250, int(style.get("fg_offset_y", 0)))),
        },
        "bio": {
            "template_id": str(bio.get("template_id") or "custom"),
            "bbcode": str(bio.get("bbcode") or ""),
        },
        "likes_count": 0,
        "liked_by_me": False,
        "created_at": int(time.time()),
        "source": "community",
    }

    if db is not None:
        existing = db.get(CommunityThemeRecord, theme_id)
        if existing:
            existing.name = normalized["name"]
            existing.description = normalized["description"]
            existing.tags_json = json.dumps(normalized["tags"], ensure_ascii=False)
            existing.payload_json = json.dumps(normalized, ensure_ascii=False)
        else:
            db.add(
                CommunityThemeRecord(
                    id=theme_id,
                    name=normalized["name"],
                    author_name=author_name,
                    author_user_id=author_user.id if author_user else None,
                    description=normalized["description"],
                    tags_json=json.dumps(normalized["tags"], ensure_ascii=False),
                    payload_json=json.dumps(normalized, ensure_ascii=False),
                    likes_count=0,
                    status="published",
                    created_at=normalized["created_at"],
                )
            )
        db.commit()

    target_file = COMMUNITY_DIR / f"{theme_id}.json"
    target_file.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")
    return normalized


def toggle_theme_like(db: Session, theme_id: str, user_id: int) -> dict[str, Any]:
    existing = db.get(ThemeLike, (user_id, theme_id))
    if existing:
        db.delete(existing)
        liked = False
    else:
        db.add(ThemeLike(user_id=user_id, theme_id=theme_id))
        liked = True
    db.commit()

    count = int(
        db.scalar(select(func.count(ThemeLike.user_id)).where(ThemeLike.theme_id == theme_id)) or 0
    )
    rec = db.get(CommunityThemeRecord, theme_id)
    if rec:
        rec.likes_count = count
        db.commit()

    return {"theme_id": theme_id, "liked": liked, "likes_count": count}
