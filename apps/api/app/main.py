from __future__ import annotations

import base64
import io
import secrets
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image
from pydantic import BaseModel

from .bio_generator import BIO_TEMPLATES, compile_and_validate_bbcode, render_bio_template
from .image_pipeline import compose_showcase_slices, generate_synthetic_background
from .media_exporter import export_slices_bundle
from .steam_importer import PRESET_BACKGROUNDS, import_steam_profile
from .sync_jobs import create_sync_job, get_sync_job, update_sync_job
from .theme_workshop import get_theme_by_id, list_all_themes, save_community_theme

EXPORT_ROOT = Path(__file__).resolve().parent.parent / "exports"
EXPORT_ROOT.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Steam AI 个人资料主题 DIY API", version="0.1.0")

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


class SyncJobUpdateRequest(BaseModel):
    token: str
    status: str | None = None
    message: str | None = None
    before_snapshot: dict[str, Any] | None = None
    uploaded_item_id: str | None = None


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "version": "0.1.0", "limits_version": "2026-12-21.1", "max_bytes": 5 * 1024 * 1024}


@app.get("/api/presets")
async def get_presets() -> dict[str, Any]:
    return {"backgrounds": PRESET_BACKGROUNDS, "bio_templates": BIO_TEMPLATES}


@app.get("/api/themes")
async def api_list_themes(tag: str | None = None, q: str | None = None) -> dict[str, Any]:
    items = list_all_themes(tag=tag, query=q)
    all_tags = sorted({t for item in list_all_themes() for t in (item.get("tags") or [])})
    return {"themes": items, "tags": all_tags}


@app.get("/api/themes/{theme_id}")
async def api_get_theme(theme_id: str) -> dict[str, Any]:
    item = get_theme_by_id(theme_id)
    if not item:
        raise HTTPException(status_code=404, detail="主题不存在")
    return item


@app.post("/api/themes")
async def api_create_theme(payload: dict[str, Any]) -> dict[str, Any]:
    try:
        return save_community_theme(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/steam/import")
async def api_import_steam(req: ImportRequest) -> dict[str, Any]:
    try:
        return await import_steam_profile(req.query)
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
    mode: Literal["featured", "artwork_dual"] = Form("featured"),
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
    preset_id: str = Form("nebula-violet"),
    background_url: str = Form(""),
    steam_id: str = Form("unknown"),
    summary_bbcode: str = Form(""),
    foreground_file: UploadFile | None = File(None),
    background_file: UploadFile | None = File(None),
) -> dict[str, Any]:
    height = max(320, min(2000, height))
    bg_img = await _load_background_image(background_url, preset_id, background_file)

    fg_img: Image.Image | None = None
    if foreground_file is not None:
        raw_fg = await foreground_file.read()
        if raw_fg:
            fg_img = Image.open(io.BytesIO(raw_fg)).convert("RGBA")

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
    bundle = export_slices_bundle(
        slices=slices,
        export_dir=export_dir,
        export_format=export_format,
        patch_hex21=patch_hex21,
        add_particles=add_particles,
    )

    # 返回轻量预览图（base64）+ 下载 URL + 自动创建 SyncJob
    preview_slices: list[dict[str, Any]] = []
    for sl, file_info in zip(slices, bundle["files"]):
        buf = io.BytesIO()
        sl["image"].save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        file_info["download_url"] = f"/api/exports/{export_id}/{file_info['filename']}"
        preview_slices.append(
            {
                "id": sl["id"],
                "label": sl["label"],
                "width": sl["width"],
                "height": sl["height"],
                "data_url": f"data:image/png;base64,{b64}",
            }
        )

    sync_job = create_sync_job(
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
async def api_get_sync_job(job_id: str) -> dict[str, Any]:
    job = get_sync_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="同步任务不存在")
    return job


@app.post("/api/sync/jobs/{job_id}/update")
async def api_update_sync_job(job_id: str, req: SyncJobUpdateRequest) -> dict[str, Any]:
    try:
        return update_sync_job(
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
