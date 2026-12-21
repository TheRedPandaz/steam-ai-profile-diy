from __future__ import annotations

import hashlib
import math
import shutil
import struct
import subprocess
import tempfile
import zipfile
from pathlib import Path
from typing import Any, Literal

import numpy as np
from PIL import Image, ImageDraw

MAX_STEAM_BYTES = 5 * 1024 * 1024  # 5 MiB 艺术作品/创意工坊硬上限
SAFE_TARGET_BYTES = 4_950_000      # 约 4.72 MiB 安全预算


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def patch_gif_trailer_0x21(src: Path, dst: Path) -> bool:
    """将标准 GIF 尾字节 0x3B 替换为社区长图兼容字节 0x21（保留原文件不覆盖）。"""
    data = bytearray(src.read_bytes())
    if len(data) < 6 or data[-1] != 0x3B:
        shutil.copy2(src, dst)
        return False
    data[-1] = 0x21
    dst.write_bytes(data)
    return True


def patch_gif_logical_height(path: Path, logical_height: int) -> bool:
    """将 GIF Header 偏移 8-9 字节（Logical Screen Height）回写为原始逻辑高度（用于 100px 底部透明垫片兼容）。"""
    data = bytearray(path.read_bytes())
    if len(data) < 10 or data[:3] != b"GIF":
        return False
    struct.pack_into("<H", data, 8, max(1, min(65535, logical_height)))
    path.write_bytes(data)
    return True


def _render_breathing_frames(
    base_img: Image.Image,
    frames_dir: Path,
    num_frames: int = 36,
    add_particles: bool = True,
    pad_bottom_transparent: int = 0,
) -> None:
    """
    生成程序化 2.5D 微动效循环帧（零脸崩、严格首尾循环）：
    - 极细腻的周期呼吸微幅起伏（~0.8%）
    - 可选飘浮星尘光点（无缝周期轨迹）
    - 可选在底部追加透明垫片（用于创意工坊 5 连长图防裁切）
    """
    rgba = base_img.convert("RGBA")
    w, h = rgba.size

    rng = np.random.default_rng(42)
    particle_count = max(10, min(32, w // 18)) if add_particles else 0
    px = rng.uniform(0.05, 0.95, size=particle_count) * w
    py = rng.uniform(0.05, 0.95, size=particle_count) * h
    pr = rng.uniform(1.2, 3.0, size=particle_count)
    phase = rng.uniform(0, 2 * math.pi, size=particle_count)

    for i in range(num_frames):
        t = (i / num_frames) * 2 * math.pi
        scale = 1.0 + 0.008 * math.sin(t)
        sw = int(round(w * scale))
        sh = int(round(h * scale))
        scaled = rgba.resize((sw, sh), Image.Resampling.BILINEAR)
        left = (sw - w) // 2
        top = (sh - h) // 2
        frame = scaled.crop((left, top, left + w, top + h))

        if particle_count > 0:
            overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            draw = ImageDraw.Draw(overlay)
            for k in range(particle_count):
                dx = math.sin(t + phase[k]) * 7.0
                dy = math.cos(t + phase[k] * 0.7) * 12.0
                cx = (px[k] + dx) % w
                cy = (py[k] + dy) % h
                alpha_val = int(95 + 115 * (0.5 + 0.5 * math.sin(t * 2 + phase[k])))
                r_px = pr[k]
                draw.ellipse(
                    (cx - r_px, cy - r_px, cx + r_px, cy + r_px),
                    fill=(235, 220, 255, alpha_val),
                )
            frame = Image.alpha_composite(frame, overlay)

        if pad_bottom_transparent > 0:
            padded = Image.new("RGBA", (w, h + pad_bottom_transparent), (0, 0, 0, 0))
            padded.paste(frame, (0, 0))
            frame = padded

        frame.save(frames_dir / f"frame_{i:04d}.png", format="PNG")


def _encode_gif_under_budget(
    base_img: Image.Image,
    out_gif: Path,
    fps: int = 15,
    duration_sec: float = 2.4,
    add_particles: bool = True,
    target_bytes: int = SAFE_TARGET_BYTES,
    pad_bottom_transparent: int = 0,
) -> dict[str, Any]:
    """FFmpeg 2-pass palettegen/paletteuse + 自适应调色板阶梯降色，确保严格低于每个展柜类型的体积硬限。"""
    ffmpeg_bin = shutil.which("ffmpeg")
    gifsicle_bin = shutil.which("gifsicle")

    with tempfile.TemporaryDirectory(prefix="steam_gif_") as tmp:
        tmp_path = Path(tmp)
        frames_dir = tmp_path / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        num_frames = max(12, min(48, int(round(fps * duration_sec))))
        _render_breathing_frames(
            base_img,
            frames_dir,
            num_frames=num_frames,
            add_particles=add_particles,
            pad_bottom_transparent=pad_bottom_transparent,
        )

        if not ffmpeg_bin:
            imgs = [
                Image.open(frames_dir / f"frame_{i:04d}.png").convert("P", palette=Image.Palette.ADAPTIVE, colors=128)
                for i in range(num_frames)
            ]
            imgs[0].save(
                out_gif,
                save_all=True,
                append_images=imgs[1:],
                duration=int(round(1000 / fps)),
                loop=0,
                optimize=True,
            )
            return {
                "encoder": "pillow_fallback",
                "colors": 128,
                "fps": fps,
                "frames": num_frames,
                "bytes": out_gif.stat().st_size,
            }

        chosen_colors = 256
        for colors in (256, 192, 128, 96, 64, 48, 32, 24):
            candidate = tmp_path / f"cand_{colors}.gif"
            cmd = [
                ffmpeg_bin,
                "-y",
                "-framerate",
                str(fps),
                "-i",
                str(frames_dir / "frame_%04d.png"),
                "-filter_complex",
                f"[0:v]split[a][b];[a]palettegen=max_colors={colors}:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle",
                "-loop",
                "0",
                str(candidate),
            ]
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

            if gifsicle_bin and candidate.stat().st_size > target_bytes:
                opt_cand = tmp_path / f"cand_{colors}_opt.gif"
                subprocess.run(
                    [gifsicle_bin, "--optimize=3", "--lossy=65", str(candidate), "-o", str(opt_cand)],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                candidate = opt_cand

            chosen_colors = colors
            shutil.copy2(candidate, out_gif)
            if out_gif.stat().st_size <= target_bytes:
                break

        return {
            "encoder": "ffmpeg_2pass" + ("+gifsicle" if gifsicle_bin else ""),
            "colors": chosen_colors,
            "fps": fps,
            "frames": num_frames,
            "bytes": out_gif.stat().st_size,
        }


def export_slices_bundle(
    slices: list[dict[str, Any]],
    export_dir: Path,
    export_format: Literal["png", "gif"] = "png",
    patch_hex21: bool = False,
    add_particles: bool = True,
    workshop_spacer_100px: bool = False,
    avatar_image: Image.Image | None = None,
    custom_info_box: dict[str, str] | None = None,
) -> dict[str, Any]:
    export_dir.mkdir(parents=True, exist_ok=True)
    exported_files: list[dict[str, Any]] = []

    for sl in slices:
        img: Image.Image = sl["image"]
        sid = sl["id"]
        max_bytes = int(sl.get("max_bytes") or MAX_STEAM_BYTES)
        safe_bytes = int(max_bytes * 0.94)
        is_workshop_slice = sid.startswith("workshop_")

        if export_format == "png":
            out_path = export_dir / f"{sid}.png"
            img.save(out_path, format="PNG", optimize=True)
            size_bytes = out_path.stat().st_size
            if size_bytes > safe_bytes:
                quant = img.convert("P", palette=Image.Palette.ADAPTIVE, colors=256)
                quant.save(out_path, format="PNG", optimize=True)
                size_bytes = out_path.stat().st_size
            if size_bytes > safe_bytes:
                quant128 = img.convert("P", palette=Image.Palette.ADAPTIVE, colors=128)
                quant128.save(out_path, format="PNG", optimize=True)
                size_bytes = out_path.stat().st_size
            exported_files.append(
                {
                    "id": sid,
                    "label": sl["label"],
                    "filename": out_path.name,
                    "width": sl["width"],
                    "height": sl["height"],
                    "format": "png",
                    "bytes": size_bytes,
                    "max_bytes": max_bytes,
                    "within_5mb": size_bytes <= max_bytes,
                    "trailer_patched": False,
                    "sha256": sha256_file(out_path),
                }
            )
        else:
            raw_gif = export_dir / f"{sid}.raw.gif"
            final_gif = export_dir / f"{sid}.gif"
            pad_px = 100 if (workshop_spacer_100px and is_workshop_slice) else 0
            gif_stats = _encode_gif_under_budget(
                img,
                raw_gif,
                add_particles=add_particles,
                target_bytes=safe_bytes,
                pad_bottom_transparent=pad_px,
            )
            shutil.copy2(raw_gif, final_gif)
            if pad_px > 0:
                patch_gif_logical_height(final_gif, sl["height"])
            patched = False
            if patch_hex21:
                patched = patch_gif_trailer_0x21(final_gif, final_gif)
            size_bytes = final_gif.stat().st_size
            exported_files.append(
                {
                    "id": sid,
                    "label": sl["label"],
                    "filename": final_gif.name,
                    "width": sl["width"],
                    "height": sl["height"],
                    "format": "gif",
                    "bytes": size_bytes,
                    "max_bytes": max_bytes,
                    "within_5mb": size_bytes <= max_bytes,
                    "trailer_patched": patched,
                    "spacer_patched": pad_px > 0,
                    "gif_stats": gif_stats,
                    "sha256": sha256_file(final_gif),
                }
            )

    # 可选导出 184×184 自定义/背景联动头像
    if avatar_image is not None:
        av_path = export_dir / "avatar_184x184.png"
        avatar_image.convert("RGBA").resize((184, 184), Image.Resampling.LANCZOS).save(av_path, format="PNG", optimize=True)
        av_bytes = av_path.stat().st_size
        exported_files.append(
            {
                "id": "avatar_184",
                "label": "个人头像 (184×184，可直接在 /edit/avatar 上传)",
                "filename": av_path.name,
                "width": 184,
                "height": 184,
                "format": "png",
                "bytes": av_bytes,
                "max_bytes": 2 * 1024 * 1024,
                "within_5mb": av_bytes <= 2 * 1024 * 1024,
                "trailer_patched": False,
                "sha256": sha256_file(av_path),
            }
        )

    # 可选随包导出自定义信息框文本
    info_txt_path: Path | None = None
    if custom_info_box and (custom_info_box.get("title") or custom_info_box.get("body")):
        info_txt_path = export_dir / "custom-info-box-bbcode.txt"
        info_txt_path.write_text(
            f"=== 标题 ===\n{custom_info_box.get('title', '')}\n\n=== 正文 BBCode ===\n{custom_info_box.get('body', '')}\n",
            encoding="utf-8",
        )

    zip_path = export_dir / "steam-showcase-bundle.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for item in exported_files:
            f_path = export_dir / item["filename"]
            zf.write(f_path, arcname=item["filename"])
        if info_txt_path and info_txt_path.is_file():
            zf.write(info_txt_path, arcname=info_txt_path.name)

    return {
        "files": exported_files,
        "zip_filename": zip_path.name,
        "all_within_5mb": all(f["within_5mb"] for f in exported_files),
    }
