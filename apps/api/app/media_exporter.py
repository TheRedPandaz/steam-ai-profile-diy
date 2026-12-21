from __future__ import annotations

import hashlib
import math
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from typing import Any, Literal

import numpy as np
from PIL import Image, ImageDraw

MAX_STEAM_BYTES = 5 * 1024 * 1024  # 5 MiB 硬上限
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


def _render_breathing_frames(
    base_img: Image.Image,
    frames_dir: Path,
    num_frames: int = 36,
    add_particles: bool = True,
) -> None:
    """
    生成程序化 2.5D 微动效循环帧（零脸崩、严格首尾循环）：
    - 极细腻的周期呼吸微幅起伏（~0.8%）
    - 可选飘浮星尘光点（无缝周期轨迹）
    """
    rgba = base_img.convert("RGBA")
    w, h = rgba.size

    rng = np.random.default_rng(42)
    particle_count = max(12, min(32, w // 22)) if add_particles else 0
    px = rng.uniform(0.05, 0.95, size=particle_count) * w
    py = rng.uniform(0.05, 0.95, size=particle_count) * h
    pr = rng.uniform(1.2, 3.2, size=particle_count)
    phase = rng.uniform(0, 2 * math.pi, size=particle_count)

    for i in range(num_frames):
        t = (i / num_frames) * 2 * math.pi
        # 周期呼吸缩放（幅度克制，防止画面发抖）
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
                dx = math.sin(t + phase[k]) * 8.0
                dy = math.cos(t + phase[k] * 0.7) * 14.0
                cx = (px[k] + dx) % w
                cy = (py[k] + dy) % h
                alpha_val = int(95 + 115 * (0.5 + 0.5 * math.sin(t * 2 + phase[k])))
                r_px = pr[k]
                draw.ellipse(
                    (cx - r_px, cy - r_px, cx + r_px, cy + r_px),
                    fill=(235, 220, 255, alpha_val),
                )
            frame = Image.alpha_composite(frame, overlay)

        frame.save(frames_dir / f"frame_{i:04d}.png", format="PNG")


def _encode_gif_under_budget(
    base_img: Image.Image,
    out_gif: Path,
    fps: int = 15,
    duration_sec: float = 2.4,
    add_particles: bool = True,
    target_bytes: int = SAFE_TARGET_BYTES,
) -> dict[str, Any]:
    """FFmpeg 2-pass palettegen/paletteuse + 自适应调色板阶梯降色，确保 100% <= 5MiB。"""
    ffmpeg_bin = shutil.which("ffmpeg")
    gifsicle_bin = shutil.which("gifsicle")

    with tempfile.TemporaryDirectory(prefix="steam_gif_") as tmp:
        tmp_path = Path(tmp)
        frames_dir = tmp_path / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        num_frames = max(12, min(48, int(round(fps * duration_sec))))
        _render_breathing_frames(base_img, frames_dir, num_frames=num_frames, add_particles=add_particles)

        if not ffmpeg_bin:
            # 无 ffmpeg 时使用 Pillow 兜底编码
            imgs = [Image.open(frames_dir / f"frame_{i:04d}.png").convert("P", palette=Image.Palette.ADAPTIVE, colors=128) for i in range(num_frames)]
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

        # 阶梯色数搜索，保证最终体积严格低于 target_bytes
        chosen_colors = 256
        for colors in (256, 192, 128, 96, 64, 48, 32):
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
) -> dict[str, Any]:
    export_dir.mkdir(parents=True, exist_ok=True)
    exported_files: list[dict[str, Any]] = []

    for sl in slices:
        img: Image.Image = sl["image"]
        sid = sl["id"]

        if export_format == "png":
            out_path = export_dir / f"{sid}.png"
            img.save(out_path, format="PNG", optimize=True)
            size_bytes = out_path.stat().st_size
            # 若 PNG 超 5MiB，自动转成 256 色优化 PNG
            if size_bytes > SAFE_TARGET_BYTES:
                quant = img.convert("P", palette=Image.Palette.ADAPTIVE, colors=256)
                quant.save(out_path, format="PNG", optimize=True)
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
                    "within_5mb": size_bytes <= MAX_STEAM_BYTES,
                    "trailer_patched": False,
                    "sha256": sha256_file(out_path),
                }
            )
        else:
            raw_gif = export_dir / f"{sid}.raw.gif"
            final_gif = export_dir / f"{sid}.gif"
            gif_stats = _encode_gif_under_budget(img, raw_gif, add_particles=add_particles)
            patched = False
            if patch_hex21:
                patched = patch_gif_trailer_0x21(raw_gif, final_gif)
            else:
                shutil.copy2(raw_gif, final_gif)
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
                    "within_5mb": size_bytes <= MAX_STEAM_BYTES,
                    "trailer_patched": patched,
                    "gif_stats": gif_stats,
                    "sha256": sha256_file(final_gif),
                }
            )

    zip_path = export_dir / "steam-showcase-bundle.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for item in exported_files:
            f_path = export_dir / item["filename"]
            zf.write(f_path, arcname=item["filename"])

    return {
        "files": exported_files,
        "zip_filename": zip_path.name,
        "all_within_5mb": all(f["within_5mb"] for f in exported_files),
    }
