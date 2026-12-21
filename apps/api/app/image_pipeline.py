from __future__ import annotations

import io
from collections import deque
from typing import Any, Literal

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ShowcaseMode = Literal["featured", "artwork_dual"]
BlendMode = Literal["baked", "transparent"]

# 1920 基准精准坐标（对齐 sapic/sapic & 2026-12 profilev2.css）
SHOWCASE_LAYOUTS: dict[str, list[dict[str, Any]]] = {
    "featured": [
        {"id": "featured_main", "label": "精选艺术作品 (630px)", "offset_x": -465, "y": 256, "w": 630},
    ],
    "artwork_dual": [
        {"id": "artwork_left", "label": "艺术作品主图 (506px)", "offset_x": -465, "y": 256, "w": 506},
        {"id": "artwork_right", "label": "艺术作品侧图 (100px)", "offset_x": 50, "y": 256, "w": 100},
    ],
}


def generate_synthetic_background(preset_id: str = "nebula-violet", width: int = 1920, height: int = 1080) -> Image.Image:
    """在未提供真实 Steam 背景图片时，生成对应主题的高质感星云/赛博/暗黑底图，便于零门槛体验和烘焙融图。"""
    y_grid, x_grid = np.mgrid[0:height, 0:width].astype(np.float32)
    xn = x_grid / width
    yn = y_grid / height

    if preset_id == "cyber-neon":
        c1 = np.exp(-(((xn - 0.18) ** 2) / 0.08 + ((yn - 0.25) ** 2) / 0.12))
        c2 = np.exp(-(((xn - 0.82) ** 2) / 0.09 + ((yn - 0.72) ** 2) / 0.14))
        r = 10 + 235 * c2 + 20 * c1
        g = 14 + 195 * c1 + 45 * c2
        b = 34 + 215 * c1 + 115 * c2
    elif preset_id == "obsidian-minimal":
        c1 = np.exp(-(((xn - 0.5) ** 2) / 0.18 + ((yn - 0.12) ** 2) / 0.15))
        r = 14 + 78 * c1
        g = 16 + 18 * c1
        b = 20 + 22 * c1
    else:
        # nebula-violet（贴近用户截图紫绿星云）
        wave = 0.5 + 0.5 * np.sin(xn * 9.0 + yn * 5.0 + np.sin(xn * 4.0) * 1.6)
        c_green = np.exp(-(((xn - 0.26) ** 2) / 0.09 + ((yn - 0.56) ** 2) / 0.11)) * (0.55 + 0.45 * wave)
        c_purple = np.exp(-(((xn - 0.72) ** 2) / 0.13 + ((yn - 0.42) ** 2) / 0.16)) * (0.6 + 0.4 * (1 - wave))
        c_magenta = np.exp(-(((xn - 0.35) ** 2) / 0.16 + ((yn - 0.82) ** 2) / 0.10))
        r = 11 + 195 * c_purple + 150 * c_magenta + 25 * c_green
        g = 8 + 188 * c_green + 30 * c_purple + 28 * c_magenta
        b = 24 + 210 * c_purple + 155 * c_green + 135 * c_magenta

    arr = np.stack([np.clip(r, 0, 255), np.clip(g, 0, 255), np.clip(b, 0, 255)], axis=-1).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


def extract_dominant_color(img: Image.Image) -> tuple[int, int, int]:
    small = img.convert("RGB").resize((64, 64), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32).reshape(-1, 3)
    # 过滤掉纯黑像素，取中高亮度区域主色作为环境光色
    lum = arr.mean(axis=1)
    bright = arr[lum > 35]
    target = bright if len(bright) > 16 else arr
    mean_rgb = target.mean(axis=0)
    return int(mean_rgb[0]), int(mean_rgb[1]), int(mean_rgb[2])


def smart_cutout(fg: Image.Image, enable_cutout: bool = True, tolerance: int = 34) -> tuple[Image.Image, str]:
    """
    高精度抠图管线：
    1. 若输入图自带真实透明区域，直接保留并做轻微边缘洁净；
    2. 若系统安装了 rembg (BiRefNet/U2Net)，自动启用 AI 神经网络抠图；
    3. 否则使用四角采样 + 泛洪连通域 + 边缘羽化算法（适合纯色/渐变底立绘），零重依赖即可开箱跑通。
    """
    rgba = fg.convert("RGBA")
    alpha = np.asarray(rgba.getchannel("A"))
    has_real_alpha = bool((alpha < 245).mean() > 0.03)

    if not enable_cutout:
        return rgba, "disabled"
    if has_real_alpha:
        return rgba, "native_alpha"

    # 可选本地 rembg / BiRefNet
    try:
        from rembg import remove as rembg_remove  # type: ignore

        buf = io.BytesIO()
        rgba.save(buf, format="PNG")
        out_bytes = rembg_remove(buf.getvalue())
        return Image.open(io.BytesIO(out_bytes)).convert("RGBA"), "rembg_ai"
    except Exception:
        pass

    # 内置快速泛洪边缘抠图（四角背景色采样 + 羽化）
    arr = np.asarray(rgba, dtype=np.int16)
    h, w, _ = arr.shape
    corners = np.array(
        [
            arr[0, 0, :3],
            arr[0, w - 1, :3],
            arr[h - 1, 0, :3],
            arr[h - 1, w - 1, :3],
        ],
        dtype=np.float32,
    )
    bg_color = np.median(corners, axis=0)
    dist = np.linalg.norm(arr[:, :, :3].astype(np.float32) - bg_color, axis=-1)

    visited = np.zeros((h, w), dtype=bool)
    mask_bg = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            if dist[y, x] <= tolerance:
                visited[y, x] = True
                mask_bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y, x] and dist[y, x] <= tolerance:
                visited[y, x] = True
                mask_bg[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                visited[ny, nx] = True
                if dist[ny, nx] <= tolerance:
                    mask_bg[ny, nx] = True
                    q.append((ny, nx))

    new_alpha = np.where(mask_bg, 0, 255).astype(np.uint8)
    alpha_img = Image.fromarray(new_alpha, mode="L").filter(ImageFilter.GaussianBlur(radius=1.0))
    rgba.putalpha(alpha_img)
    return rgba, "edge_flood_fallback"


def apply_light_wrap_and_color_match(
    fg_rgba: Image.Image,
    bg_crop: Image.Image,
    light_wrap_strength: float = 0.28,
    color_match_strength: float = 0.18,
) -> Image.Image:
    """
    参考 Steam Showcase Studio 的环境光融色（Light Wrap）与主色调轻融合：
    - 避免把人物整体染脏，只在边缘半透明/外圈 6-14px 内以 Screen 混合叠加背景模糊光；
    - 轻微校正暗部与整体色温贴合背景。
    """
    fg_rgba = fg_rgba.convert("RGBA")
    bg_rgb = bg_crop.convert("RGB").resize(fg_rgba.size, Image.Resampling.BILINEAR)

    fg_arr = np.asarray(fg_rgba, dtype=np.float32)
    alpha = fg_arr[:, :, 3:4] / 255.0

    # 1. 轻度色调贴合（保护中高亮度肤色）
    if color_match_strength > 0:
        dom_r, dom_g, dom_b = extract_dominant_color(bg_rgb)
        tint = np.array([dom_r, dom_g, dom_b], dtype=np.float32).reshape(1, 1, 3)
        fg_rgb = fg_arr[:, :, :3]
        lum = fg_rgb.mean(axis=2, keepdims=True) / 255.0
        # 暗部受环境光影响更大，亮部保留人物原色
        weight = color_match_strength * (1.0 - 0.55 * lum)
        fg_arr[:, :, :3] = fg_rgb * (1.0 - weight) + tint * weight

    # 2. Light Wrap：边缘柔光包裹
    if light_wrap_strength > 0:
        blurred_bg = np.asarray(bg_rgb.filter(ImageFilter.GaussianBlur(radius=18)), dtype=np.float32)
        eroded = Image.fromarray((alpha[:, :, 0] * 255).astype(np.uint8), mode="L").filter(ImageFilter.MinFilter(size=9))
        inner_alpha = np.asarray(eroded.filter(ImageFilter.GaussianBlur(radius=5)), dtype=np.float32)[:, :, None] / 255.0
        edge_band = np.clip(alpha - inner_alpha, 0.0, 1.0)

        fg_norm = fg_arr[:, :, :3] / 255.0
        bg_norm = blurred_bg / 255.0
        screened = 1.0 - (1.0 - fg_norm) * (1.0 - bg_norm)
        mix = np.clip(edge_band * light_wrap_strength * 2.2, 0.0, 0.75)
        fg_arr[:, :, :3] = (fg_norm * (1.0 - mix) + screened * mix) * 255.0

    out = np.clip(fg_arr, 0, 255).astype(np.uint8)
    result = Image.fromarray(out, mode="RGBA")
    # 轻微对比度提升，避免融色后发灰
    rgb_enh = ImageEnhance.Contrast(result.convert("RGB")).enhance(1.04)
    rgb_enh = rgb_enh.convert("RGBA")
    rgb_enh.putalpha(result.getchannel("A"))
    return rgb_enh


def compose_showcase_slices(
    bg_img: Image.Image,
    fg_img: Image.Image | None,
    mode: ShowcaseMode = "featured",
    blend_mode: BlendMode = "baked",
    height: int = 820,
    fg_scale: float = 1.0,
    fg_offset_x: int = 0,
    fg_offset_y: int = 0,
    enable_cutout: bool = True,
    light_wrap: float = 0.28,
    color_match: float = 0.18,
    bg_y_offset: int = 0,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """
    先在虚拟全展柜画布上完成统一融色与排版，再按 Steam 精确像素坐标切片：
    - featured: 630 x height
    - artwork_dual: 虚拟宽 615 (506 + 9px 间隙 + 100) x height，再切出左 506 与右 100
    """
    # 统一按 1920 宽基准缩放背景
    bg_rgb = bg_img.convert("RGB")
    if bg_rgb.width != 1920:
        new_h = max(height + 300, int(round(bg_rgb.height * (1920 / bg_rgb.width))))
        bg_rgb = bg_rgb.resize((1920, new_h), Image.Resampling.LANCZOS)
    if bg_rgb.height < 256 + bg_y_offset + height:
        # 底部平滑延展防止越界
        padded = Image.new("RGB", (1920, 256 + bg_y_offset + height), extract_dominant_color(bg_rgb))
        padded.paste(bg_rgb, (0, 0))
        bg_rgb = padded

    canvas_w = 630 if mode == "featured" else 615
    base_x = 1920 // 2 - 465  # 495
    base_y = max(0, 256 + bg_y_offset)
    bg_crop = bg_rgb.crop((base_x, base_y, base_x + canvas_w, base_y + height))

    if blend_mode == "baked":
        master = bg_crop.convert("RGBA")
    else:
        master = Image.new("RGBA", (canvas_w, height), (0, 0, 0, 0))

    cutout_engine = "none"
    if fg_img is not None:
        cut_fg, cutout_engine = smart_cutout(fg_img, enable_cutout=enable_cutout)
        # 按画布宽度等比适配后乘以 fg_scale
        base_ratio = min(canvas_w / cut_fg.width, height / cut_fg.height)
        target_w = max(32, int(round(cut_fg.width * base_ratio * fg_scale)))
        target_h = max(32, int(round(cut_fg.height * base_ratio * fg_scale)))
        resized_fg = cut_fg.resize((target_w, target_h), Image.Resampling.LANCZOS)

        paste_x = (canvas_w - target_w) // 2 + fg_offset_x
        paste_y = (height - target_h) // 2 + fg_offset_y

        # 创建与画布同尺寸的前景层用于精准 Light Wrap
        fg_layer = Image.new("RGBA", (canvas_w, height), (0, 0, 0, 0))
        fg_layer.paste(resized_fg, (paste_x, paste_y), resized_fg)

        blended_fg = apply_light_wrap_and_color_match(
            fg_layer,
            bg_crop,
            light_wrap_strength=light_wrap,
            color_match_strength=color_match,
        )
        master = Image.alpha_composite(master, blended_fg)

    slices_out: list[dict[str, Any]] = []
    if mode == "featured":
        slices_out.append(
            {
                "id": "featured_main",
                "label": "精选艺术作品主图 (630px)",
                "width": 630,
                "height": height,
                "image": master,
            }
        )
    else:
        left_img = master.crop((0, 0, 506, height))
        right_img = master.crop((515, 0, 615, height))  # 跳过 9px 间隙
        slices_out.append(
            {
                "id": "artwork_left",
                "label": "艺术作品主图 (506px)",
                "width": 506,
                "height": height,
                "image": left_img,
            }
        )
        slices_out.append(
            {
                "id": "artwork_right",
                "label": "艺术作品右侧长条 (100px)",
                "width": 100,
                "height": height,
                "image": right_img,
            }
        )

    dom_r, dom_g, dom_b = extract_dominant_color(bg_crop)
    meta = {
        "mode": mode,
        "blend_mode": blend_mode,
        "canvas_width": canvas_w,
        "height": height,
        "cutout_engine": cutout_engine,
        "dominant_color": f"#{dom_r:02x}{dom_g:02x}{dom_b:02x}",
    }
    return slices_out, meta
