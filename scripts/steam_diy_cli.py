#!/usr/bin/env python3
"""
Steam AI 个人资料主题 DIY —— AI Agent 专用一键无头 CLI

用途：任何 AI Agent（Claude Code / Codex / Cursor / Antigravity / OpenCode 等）
无需启动前端界面，即可直接调用本 CLI 为用户完成：
  1. 浏览/添加社区创意工坊主题 (themes list / themes add)
  2. 导入玩家公开 Steam 主页信息 (import)
  3. 一键套用社区主题 + 抠图融色 + 生成 ≤5MiB 静态/微动效展柜包 + 整活简介 (build)
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API_DIR = ROOT / "apps" / "api"
sys.path.insert(0, str(API_DIR))

from PIL import Image  # noqa: E402
from app.bio_generator import compile_and_validate_bbcode  # noqa: E402
from app.image_pipeline import compose_showcase_slices, generate_synthetic_background  # noqa: E402
from app.media_exporter import export_slices_bundle  # noqa: E402
from app.steam_importer import import_steam_profile  # noqa: E402
from app.theme_workshop import get_theme_by_id, list_all_themes, save_community_theme  # noqa: E402


def cmd_themes_list(args: argparse.Namespace) -> None:
    items = list_all_themes(tag=args.tag, query=args.query)
    if args.json:
        print(json.dumps(items, ensure_ascii=False, indent=2))
        return
    for t in items:
        tags = ", ".join(t.get("tags") or [])
        sc = t.get("showcase") or {}
        print(f"- [{t['id']}] {t['name']} (作者: {t.get('author')}, 来源: {t.get('source')})")
        print(f"  规格: {sc.get('mode')} / {sc.get('export_format')} / 标签: {tags}")


def cmd_themes_add(args: argparse.Namespace) -> None:
    raw = json.loads(Path(args.file).read_text(encoding="utf-8"))
    saved = save_community_theme(raw)
    print(json.dumps(saved, ensure_ascii=False, indent=2))


def cmd_import(args: argparse.Namespace) -> None:
    data = asyncio.run(import_steam_profile(args.query))
    print(json.dumps(data, ensure_ascii=False, indent=2))


def cmd_build(args: argparse.Namespace) -> None:
    theme = get_theme_by_id(args.theme) if args.theme else None
    if args.theme and not theme:
        raise SystemExit(f"错误：未找到主题 ID '{args.theme}'，请先运行 `themes list` 查看可用主题。")

    sc = (theme or {}).get("showcase") or {}
    st = (theme or {}).get("style") or {}
    bio_cfg = (theme or {}).get("bio") or {}

    mode = args.mode or sc.get("mode") or "featured"
    blend_mode = args.blend_mode or sc.get("blend_mode") or "baked"
    export_format = args.format or sc.get("export_format") or "png"
    height = args.height or int(sc.get("height") or 820)
    light_wrap = args.light_wrap if args.light_wrap is not None else float(st.get("light_wrap", 0.28))
    color_match = args.color_match if args.color_match is not None else float(st.get("color_match", 0.18))
    preset_id = args.preset or st.get("preset_id") or "nebula-violet"
    add_particles = sc.get("add_particles", True) if args.particles is None else args.particles
    patch_hex21 = bool(args.patch_hex21 or sc.get("patch_hex21", False))

    if args.bg:
        bg_img = Image.open(args.bg).convert("RGB")
    else:
        bg_img = generate_synthetic_background(preset_id=preset_id)

    fg_img = Image.open(args.fg).convert("RGBA") if args.fg else None

    slices, meta = compose_showcase_slices(
        bg_img=bg_img,
        fg_img=fg_img,
        mode=mode,
        blend_mode=blend_mode,
        height=height,
        fg_scale=args.scale if args.scale is not None else float(st.get("fg_scale", 1.0)),
        fg_offset_x=args.offset_x if args.offset_x is not None else int(st.get("fg_offset_x", 0)),
        fg_offset_y=args.offset_y if args.offset_y is not None else int(st.get("fg_offset_y", 0)),
        enable_cutout=not args.no_cutout,
        light_wrap=light_wrap,
        color_match=color_match,
    )

    out_dir = Path(args.out).resolve()
    bundle = export_slices_bundle(
        slices=slices,
        export_dir=out_dir,
        export_format=export_format,
        patch_hex21=patch_hex21,
        add_particles=add_particles,
    )

    bbcode = args.bio or bio_cfg.get("bbcode") or ""
    bio_report = compile_and_validate_bbcode(bbcode) if bbcode else None
    if bbcode:
        (out_dir / "summary_bbcode.txt").write_text(bbcode, encoding="utf-8")

    result = {
        "ok": True,
        "theme_used": theme["id"] if theme else None,
        "output_dir": str(out_dir),
        "meta": meta,
        "bundle": bundle,
        "bio": bio_report,
        "next_step": "将生成的文件通过浏览器 MV3 扩展或前往 https://steamcommunity.com/sharedfiles/edititem/767/3/ 上传。",
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="Steam AI 个人资料主题 DIY 无头 CLI（AI Agent 友好）")
    sub = parser.add_subparsers(dest="command", required=True)

    p_themes = sub.add_parser("themes", help="管理社区主题创意工坊")
    t_sub = p_themes.add_subparsers(dest="themes_cmd", required=True)

    p_t_list = t_sub.add_parser("list", help="列出全部官方与社区主题")
    p_t_list.add_argument("--tag", default=None)
    p_t_list.add_argument("--query", default=None)
    p_t_list.add_argument("--json", action="store_true")
    p_t_list.set_defaults(func=cmd_themes_list)

    p_t_add = t_sub.add_parser("add", help="导入一个主题 JSON 到社区创意工坊")
    p_t_add.add_argument("--file", required=True, help="符合 themes/SCHEMA.json 的 JSON 文件路径")
    p_t_add.set_defaults(func=cmd_themes_add)

    p_imp = sub.add_parser("import", help="抓取公开 Steam 主页信息")
    p_imp.add_argument("--query", required=True, help="SteamID64、自定义 ID 或完整个人资料 URL")
    p_imp.set_defaults(func=cmd_import)

    p_build = sub.add_parser("build", help="一键套用主题、抠图融色并导出 ≤5MiB 展柜素材包")
    p_build.add_argument("--theme", default=None, help="社区/官方主题 ID（见 themes list）")
    p_build.add_argument("--fg", default=None, help="角色立绘图片路径（PNG/JPG/WebP）")
    p_build.add_argument("--bg", default=None, help="自定义 1920 背景图片路径")
    p_build.add_argument("--preset", default=None, help="内置背景预设：nebula-violet / cyber-neon / obsidian-minimal")
    p_build.add_argument("--mode", choices=["featured", "artwork_dual"], default=None)
    p_build.add_argument("--blend-mode", choices=["baked", "transparent"], default=None)
    p_build.add_argument("--format", choices=["png", "gif"], default=None)
    p_build.add_argument("--height", type=int, default=None)
    p_build.add_argument("--scale", type=float, default=None)
    p_build.add_argument("--offset-x", type=int, default=None)
    p_build.add_argument("--offset-y", type=int, default=None)
    p_build.add_argument("--light-wrap", type=float, default=None)
    p_build.add_argument("--color-match", type=float, default=None)
    p_build.add_argument("--no-cutout", action="store_true", help="关闭自动抠图")
    p_build.add_argument("--particles", action=argparse.BooleanOptionalAction, default=None)
    p_build.add_argument("--patch-hex21", action="store_true", help="对 GIF 应用 0x3B -> 0x21 长图兼容补丁")
    p_build.add_argument("--bio", default=None, help="覆盖主题默认 BBCode 简介")
    p_build.add_argument("--out", default=str(ROOT / "output" / "cli-build"), help="导出目录")
    p_build.set_defaults(func=cmd_build)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
