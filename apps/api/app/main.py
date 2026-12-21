from __future__ import annotations

import base64
import io
import os
import secrets
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from PIL import Image
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .auth import (
    build_steam_openid_redirect_url,
    create_access_token,
    get_optional_user,
    hash_password,
    require_user,
    serialize_user,
    verify_password,
    verify_steam_openid_callback,
)
from .bio_generator import (
    BIO_TEMPLATES,
    CUSTOM_INFO_BOX_TEMPLATES,
    compile_and_validate_bbcode,
    render_bio_template,
)
from .database import get_db, init_db
from .image_pipeline import compose_avatar_184, compose_showcase_slices, generate_synthetic_background
from .media_exporter import export_slices_bundle
from .models import User
from .points_estimator import estimate_profile_points
from .steam_importer import PRESET_BACKGROUNDS, import_steam_profile
from .steam_mirror import fetch_steam_profile_mirror_html
from .sync_jobs import create_sync_job, get_sync_job, update_sync_job
from .theme_workshop import get_theme_by_id, list_all_themes, save_community_theme, toggle_theme_like

EXPORT_ROOT = Path(__file__).resolve().parent.parent / "exports"
EXPORT_ROOT.mkdir(parents=True, exist_ok=True)
PUBLIC_WEB_URL = os.getenv("PUBLIC_WEB_URL", "http://127.0.0.1:5173").rstrip("/")
PUBLIC_API_URL = os.getenv("PUBLIC_API_URL", "http://127.0.0.1:8765").rstrip("/")

init_db()

app = FastAPI(title="Steam AI 个人资料主题 DIY API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ImportRequest(BaseModel):
    query: str


class BioRenderRequest(BaseModel):
    template_id: str
    variables: dict[str, str] | None = None


class BioValidateRequest(BaseModel):
    bbcode: str


class PointsEstimateRequest(BaseModel):
    parts: list[dict[str, Any]]


class RegisterRequest(BaseModel):
    email: str
    username: str
    password: str


class LoginRequest(BaseModel):
    identifier: str
    password: str


class SyncJobUpdateRequest(BaseModel):
    token: str
    status: str | None = None
    message: str | None = None
    before_snapshot: dict[str, Any] | None = None
    uploaded_item_id: str | None = None


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "ok": True,
        "version": "0.2.0",
        "limits_version": "2026-12-21.1",
        "max_bytes": 5 * 1024 * 1024,
        "auth_modes": ["email_password", "steam_openid"],
    }


# ==================== 用户认证与 Steam OpenID 2.0 ====================


@app.post("/api/auth/register")
async def api_register(req: RegisterRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    email = req.email.strip().lower()
    username = req.username.strip()
    if "@" not in email or len(email) < 5:
        raise HTTPException(status_code=400, detail="请输入有效的邮箱地址")
    if len(username) < 2 or len(username) > 40:
        raise HTTPException(status_code=400, detail="用户名长度需在 2–40 字符之间")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="密码至少需要 6 位")

    exists = db.scalar(select(User).where(User.email == email))
    if exists:
        raise HTTPException(status_code=409, detail="该邮箱已被注册，请直接登录")

    user = User(
        email=email,
        username=username,
        password_hash=hash_password(req.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": serialize_user(user)}


@app.post("/api/auth/login")
async def api_login(req: LoginRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    ident = req.identifier.strip()
    user = db.scalar(select(User).where(or_(User.email == ident.lower(), User.username == ident)))
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": serialize_user(user)}


@app.get("/api/auth/me")
async def api_me(user: User = Depends(require_user)) -> dict[str, Any]:
    return {"user": serialize_user(user)}


@app.get("/api/auth/steam/login")
async def api_steam_openid_login() -> RedirectResponse:
    callback = f"{PUBLIC_API_URL}/api/auth/steam/callback"
    redirect_url = build_steam_openid_redirect_url(callback_url=callback, realm=PUBLIC_API_URL)
    return RedirectResponse(url=redirect_url)


@app.get("/api/auth/steam/callback")
async def api_steam_openid_callback(request: Request, db: Session = Depends(get_db)) -> RedirectResponse:
    steam_id = await verify_steam_openid_callback(dict(request.query_params))
    user = db.scalar(select(User).where(User.steam_id == steam_id))
    if not user:
        persona_name = f"Steam_{steam_id[-6:]}"
        avatar_url = ""
        try:
            snap = await import_steam_profile(steam_id)
            persona_name = snap.get("persona_name") or persona_name
            avatar_url = snap.get("avatar_url") or ""
        except Exception:
            pass
        user = User(username=persona_name, steam_id=steam_id, avatar_url=avatar_url)
        db.add(user)
        db.commit()
        db.refresh(user)
    token = create_access_token(user)
    return RedirectResponse(url=f"{PUBLIC_WEB_URL}/?auth_token={token}")


# ==================== 预设与主题创意工坊 ====================


@app.get("/api/presets")
async def get_presets() -> dict[str, Any]:
    return {
        "backgrounds": PRESET_BACKGROUNDS,
        "bio_templates": BIO_TEMPLATES,
        "info_box_templates": CUSTOM_INFO_BOX_TEMPLATES,
    }


@app.get("/api/themes")
async def api_list_themes(
    tag: str | None = None,
    q: str | None = None,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> dict[str, Any]:
    uid = user.id if user else None
    items = list_all_themes(db=db, tag=tag, query=q, current_user_id=uid)
    all_tags = sorted({t for item in list_all_themes(db=db) for t in (item.get("tags") or [])})
    return {"themes": items, "tags": all_tags}


@app.get("/api/themes/{theme_id}")
async def api_get_theme(theme_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    item = get_theme_by_id(theme_id, db=db)
    if not item:
        raise HTTPException(status_code=404, detail="主题不存在")
    return item


@app.post("/api/themes")
async def api_create_theme(
    payload: dict[str, Any],
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> dict[str, Any]:
    try:
        return save_community_theme(payload, db=db, author_user=user)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/themes/{theme_id}/like")
async def api_like_theme(
    theme_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_user),
) -> dict[str, Any]:
    if not get_theme_by_id(theme_id, db=db):
        raise HTTPException(status_code=404, detail="主题不存在")
    return toggle_theme_like(db=db, theme_id=theme_id, user_id=user.id)


# ==================== Steam 导入、简介、合成导出与同步 ====================


@app.post("/api/steam/import")
async def api_import_steam(req: ImportRequest) -> dict[str, Any]:
    try:
        return await import_steam_profile(req.query)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/steam/estimate-points")
async def api_steam_estimate_points(req: PointsEstimateRequest) -> dict[str, Any]:
    """自动核算当前 Steam 主页内所有需要花费 Steam 点数的装饰与展柜升级明细。"""
    return await estimate_profile_points(req.parts)


_APP_NAME_CACHE: dict[str, dict[str, Any]] = {}


@app.get("/api/steam/resolve-asset")
async def api_steam_resolve_asset(appid: str) -> dict[str, Any]:
    """根据 Steam AppID 查询官方真实游戏名称，便于在元素检查器中展示资产真实归属与市场直达链接。"""
    clean_id = appid.strip()
    if not clean_id.isdigit():
        return {"appid": clean_id, "game_name": None}
    if clean_id in _APP_NAME_CACHE:
        return _APP_NAME_CACHE[clean_id]

    game_name = None
    header_image = ""
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://store.steampowered.com/api/appdetails",
                params={"appids": clean_id, "l": "schinese"},
            )
            if resp.status_code == 200:
                payload = resp.json().get(clean_id, {})
                if payload.get("success") and payload.get("data"):
                    game_name = payload["data"].get("name")
                    header_image = payload["data"].get("header_image", "")
    except Exception:
        pass

    result = {
        "appid": clean_id,
        "game_name": game_name,
        "header_image": header_image,
        "store_url": f"https://store.steampowered.com/app/{clean_id}/",
        "points_shop_url": f"https://store.steampowered.com/points/shop/app/{clean_id}",
        "market_cards_url": f"https://steamcommunity.com/market/search?appid=753&category_753_Game%5B%5D=tag_app_{clean_id}&category_753_cardborder%5B%5D=tag_cardborder_0",
        "market_backgrounds_url": f"https://steamcommunity.com/market/search?appid=753&category_753_Game%5B%5D=tag_app_{clean_id}&category_753_item_class%5B%5D=tag_item_class_3",
    }
    _APP_NAME_CACHE[clean_id] = result
    return result


@app.get("/api/steam/mirror")
async def api_steam_mirror(url: str):
    """将真实 Steam 个人资料页 1:1 框在工作台 iframe 中预览，并支持 postMessage 实时热更新展柜/背景/简介。"""
    try:
        return await fetch_steam_profile_mirror_html(url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/bio/render")
async def api_bio_render(req: BioRenderRequest) -> dict[str, Any]:
    return render_bio_template(req.template_id, req.variables)


@app.post("/api/bio/validate")
async def api_bio_validate(req: BioValidateRequest) -> dict[str, Any]:
    return compile_and_validate_bbcode(req.bbcode)


async def _load_background_image(bg_url: str, preset_id: str, bg_upload: UploadFile | None) -> Image.Image:
    if bg_upload is not None:
        raw = await bg_upload.read()
        if raw:
            return Image.open(io.BytesIO(raw)).convert("RGB")
    if bg_url.strip():
        try:
            async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
                resp = await client.get(bg_url.strip())
                if resp.status_code == 200 and resp.content:
                    return Image.open(io.BytesIO(resp.content)).convert("RGB")
        except Exception:
            pass
    return generate_synthetic_background(preset_id=preset_id)


@app.post("/api/compose-and-export")
async def api_compose_and_export(
    mode: Literal["featured", "artwork_dual", "workshop_5", "screenshot_4", "guide_4"] = Form("featured"),
    blend_mode: Literal["baked", "transparent"] = Form("baked"),
    export_format: Literal["png", "gif"] = Form("png"),
    height: int = Form(820),
    fg_scale: float = Form(1.0),
    fg_offset_x: int = Form(0),
    fg_offset_y: int = Form(0),
    enable_cutout: bool = Form(True),
    light_wrap: float = Form(0.28),
    color_match: float = Form(0.18),
    patch_hex21: bool = Form(False),
    add_particles: bool = Form(True),
    workshop_spacer_100px: bool = Form(False),
    export_avatar: bool = Form(False),
    avatar_match_bg: bool = Form(False),
    avatar_scale: float = Form(1.0),
    avatar_offset_x: int = Form(0),
    avatar_offset_y: int = Form(0),
    preset_id: str = Form("nebula-violet"),
    background_url: str = Form(""),
    steam_id: str = Form("unknown"),
    summary_bbcode: str = Form(""),
    info_box_title: str = Form(""),
    info_box_body: str = Form(""),
    foreground_file: UploadFile | None = File(None),
    background_file: UploadFile | None = File(None),
    avatar_file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    height = max(160, min(2000, height))
    bg_img = await _load_background_image(background_url, preset_id, background_file)

    fg_img: Image.Image | None = None
    if foreground_file is not None:
        raw_fg = await foreground_file.read()
        if raw_fg:
            fg_img = Image.open(io.BytesIO(raw_fg)).convert("RGBA")

    av_img_src: Image.Image | None = None
    if avatar_file is not None:
        raw_av = await avatar_file.read()
        if raw_av:
            av_img_src = Image.open(io.BytesIO(raw_av)).convert("RGBA")

    composed_avatar: Image.Image | None = None
    if export_avatar or avatar_match_bg or av_img_src is not None:
        composed_avatar = compose_avatar_184(
            bg_img=bg_img,
            avatar_img=av_img_src,
            match_background=avatar_match_bg,
            scale=avatar_scale,
            offset_x=avatar_offset_x,
            offset_y=avatar_offset_y,
        )

    slices, meta = compose_showcase_slices(
        bg_img=bg_img,
        fg_img=fg_img,
        mode=mode,
        blend_mode=blend_mode,
        height=height,
        fg_scale=fg_scale,
        fg_offset_x=fg_offset_x,
        fg_offset_y=fg_offset_y,
        enable_cutout=enable_cutout,
        light_wrap=light_wrap,
        color_match=color_match,
    )

    export_id = secrets.token_hex(6)
    export_dir = EXPORT_ROOT / export_id
    custom_info_payload = (
        {"title": info_box_title, "body": info_box_body}
        if (info_box_title.strip() or info_box_body.strip())
        else None
    )
    bundle = export_slices_bundle(
        slices=slices,
        export_dir=export_dir,
        export_format=export_format,
        patch_hex21=patch_hex21,
        add_particles=add_particles,
        workshop_spacer_100px=workshop_spacer_100px,
        avatar_image=composed_avatar,
        custom_info_box=custom_info_payload,
    )

    preview_slices: list[dict[str, Any]] = []
    slice_map = {sl["id"]: sl for sl in slices}
    for file_info in bundle["files"]:
        file_info["download_url"] = f"/api/exports/{export_id}/{file_info['filename']}"
        if file_info["id"] in slice_map:
            sl = slice_map[file_info["id"]]
            buf = io.BytesIO()
            sl["image"].save(buf, format="PNG")
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            preview_slices.append(
                {
                    "id": sl["id"],
                    "label": sl["label"],
                    "width": sl["width"],
                    "height": sl["height"],
                    "data_url": f"data:image/png;base64,{b64}",
                }
            )
        elif file_info["id"] == "avatar_184" and composed_avatar is not None:
            buf = io.BytesIO()
            composed_avatar.save(buf, format="PNG")
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            preview_slices.append(
                {
                    "id": "avatar_184",
                    "label": "个人头像 (184×184)",
                    "width": 184,
                    "height": 184,
                    "data_url": f"data:image/png;base64,{b64}",
                }
            )

    sync_job = create_sync_job(
        db=db,
        export_id=export_id,
        steam_id=steam_id,
        showcase_mode=mode,
        files=bundle["files"],
        summary_bbcode=summary_bbcode,
    )

    return {
        "export_id": export_id,
        "meta": meta,
        "bundle": {
            "files": bundle["files"],
            "zip_url": f"/api/exports/{export_id}/{bundle['zip_filename']}",
            "all_within_5mb": bundle["all_within_5mb"],
        },
        "previews": preview_slices,
        "sync_job": sync_job,
    }


@app.get("/api/exports/{export_id}/{filename}")
async def api_download_export(export_id: str, filename: str) -> FileResponse:
    if "/" in export_id or "\\" in export_id or "/" in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="非法路径")
    target = EXPORT_ROOT / export_id / filename
    if not target.is_file():
        raise HTTPException(status_code=404, detail="导出文件不存在")
    return FileResponse(path=target, filename=filename)


@app.get("/api/sync/jobs/{job_id}")
async def api_get_sync_job(job_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    job = get_sync_job(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="同步任务不存在")
    return job


@app.post("/api/sync/jobs/{job_id}/update")
async def api_update_sync_job(
    job_id: str,
    req: SyncJobUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return update_sync_job(
            db=db,
            job_id=job_id,
            token=req.token,
            status=req.status,
            message=req.message,
            before_snapshot=req.before_snapshot,
            uploaded_item_id=req.uploaded_item_id,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
