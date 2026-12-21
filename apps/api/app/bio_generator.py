from __future__ import annotations

import re
from typing import Any

ALLOWED_BBCODE_TAGS = {"h1", "h2", "h3", "b", "u", "i", "strike", "spoiler", "noparse", "hr", "url"}

BIO_TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "vac-meme",
        "name": "蓝色整活告警（截图同款风格）",
        "category": "整活 / 趣味",
        "template": "[h1]{count}个记录在案的 {label} | 信息[/h1]\n[b]状态：[/b]{status} · [spoiler]{secret}[/spoiler]",
        "defaults": {
            "count": "591512651",
            "label": "摸鱼封禁",
            "status": "仅在周末上线",
            "secret": "其实我只是个普通休闲玩家",
        },
        "notice": "提示：仅作纯文字娱乐排版，不涉及任何真实封禁状态修改；请勿冒充 Valve 官方公告。",
    },
    {
        "id": "anime-card",
        "name": "二次元角色档案卡",
        "category": "二次元 / 展柜配套",
        "template": (
            "[h1]✦ {nickname} // PROFILE[/h1]\n"
            "────────────────────────\n"
            "[b]主推角色：[/b]{character}\n"
            "[b]常玩游戏：[/b]{games}\n"
            "[b]个性签名：[/b][i]{quote}[/i]"
        ),
        "defaults": {
            "nickname": "Zero./gg",
            "character": "绫波丽 / Rei Ayanami",
            "games": "CS2 · Cyberpunk 2077 · Elden Ring",
            "quote": "星云之下，保持热爱。",
        },
    },
    {
        "id": "terminal-readme",
        "name": "极客终端 README",
        "category": "赛博 / 极客",
        "template": (
            "[h1]$ whoami -> {nickname}[/h1]\n"
            "┌──────────────────────────┐\n"
            "│ [b]ROLE[/b]   : {role}\n"
            "│ [b]STACK[/b]  : {games}\n"
            "│ [b]PING[/b]   : {status}\n"
            "└──────────────────────────┘"
        ),
        "defaults": {
            "nickname": "Zero./gg",
            "role": "全栈玩家 / AI 创作者",
            "games": "FPS · 独立游戏 · 魂系",
            "status": "欢迎留言 / 加好友请备注",
        },
    },
    {
        "id": "minimal-vapor",
        "name": "极简暗黑名片",
        "category": "极简 / 留白",
        "template": "[b]{nickname}[/b]  //  {city}\n[i]“{quote}”[/i]\n[spoiler]好友位常开 · 礼貌交流[/spoiler]",
        "defaults": {
            "nickname": "Zero./gg",
            "city": "Guangxi, China",
            "quote": "Less noise, more frames.",
        },
    },
]

CUSTOM_INFO_BOX_TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "info-aesthetic-card",
        "name": "高颜值个人名片 + 社交导航",
        "category": "名片 / 审美",
        "title": "✦ ABOUT ME // PROFILE CARD",
        "body": (
            "[h1]WELCOME TO MY STEAM SPACE[/h1]\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            "◈ [b]常驻游戏：[/b]CS2 · Cyberpunk 2077 · Elden Ring · 独立精品\n"
            "◈ [b]外设装备：[/b]4K OLED 240Hz · 客制化机械键盘 · 轻量无线鼠\n"
            "◈ [b]加好友须知：[/b]开黑/交流美化欢迎留言，不接陌生库存交易\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            "[i]“Play slow, frame every scene.”[/i]  ·  [spoiler]找到彩蛋了？留言打个招呼吧[/spoiler]"
        ),
    },
    {
        "id": "info-pc-specs",
        "name": "硬核主机配置清单（极客风）",
        "category": "硬件 / 极客",
        "title": "⚙ RIG & PERIPHERALS",
        "body": (
            "[code]\n"
            "CPU   :: AMD Ryzen 9 / Apple Silicon\n"
            "GPU   :: RTX 4090 / 5080\n"
            "RAM   :: 64GB DDR5 6000MHz\n"
            "DISP  :: 32\" 4K 240Hz OLED\n"
            "AUDIO :: Open-Back Studio Headphones\n"
            "[/code]\n"
            "[b]当前状态：[/b]全成就猎人 / Steam 主页美化玩家"
        ),
    },
    {
        "id": "info-progress-bars",
        "name": "进度条 + 个人属性面板",
        "category": "二次元 / 像素进度条",
        "title": "◈ PLAYER STATS & STATUS",
        "body": (
            "[h1]SYSTEM STATUS // ONLINE[/h1]\n"
            "FPS 枪法　　████████░░  80%\n"
            "剧情沉浸　　██████████ 100%\n"
            "摸鱼强度　　█████████░  92%\n"
            "库存吃灰　　██████████ 100%\n\n"
            "[quote=今日心情]在星云背景与长图展柜之间反复微调 1px 的强迫症患者。[/quote]"
        ),
    },
]


def compile_and_validate_bbcode(raw_text: str) -> dict[str, Any]:
    """校验 Steam BBCode 标签配对与字符/UTF-8 字节长度。"""
    text = raw_text.strip()
    open_stack: list[str] = []
    warnings: list[str] = []

    for match in re.finditer(r"\[(/?)([a-zA-Z0-9]+)(?:=[^\]]+)?\]", text):
        is_close = bool(match.group(1))
        tag = match.group(2).lower()
        if tag not in ALLOWED_BBCODE_TAGS:
            warnings.append(f"标签 [{tag}] 不在 Steam 官方基础 BBCode 白名单内，可能原样显示。")
            continue
        if tag == "hr":
            continue
        if not is_close:
            open_stack.append(tag)
        else:
            if open_stack and open_stack[-1] == tag:
                open_stack.pop()
            else:
                warnings.append(f"检测到未正确配对的闭合标签 [/{tag}]。")

    if open_stack:
        warnings.append(f"以下标签未闭合：{', '.join(f'[{t}]' for t in open_stack)}。")

    char_count = len(text)
    byte_count = len(text.encode("utf-8"))
    if char_count > 300:
        warnings.append("个人资料顶部简介建议控制在 300 字符以内；长篇内容建议放入「自定义信息框（Custom Info Box）」。")

    return {
        "bbcode": text,
        "char_count": char_count,
        "utf8_bytes": byte_count,
        "valid": len([w for w in warnings if "未闭合" in w or "未正确配对" in w]) == 0,
        "warnings": warnings,
    }


def render_bio_template(template_id: str, variables: dict[str, str] | None = None) -> dict[str, Any]:
    tpl = next((t for t in BIO_TEMPLATES if t["id"] == template_id), BIO_TEMPLATES[0])
    merged = dict(tpl["defaults"])
    if variables:
        for k, v in variables.items():
            if v is not None and str(v).strip() != "":
                merged[k] = str(v).strip()
    rendered = tpl["template"].format(**merged)
    report = compile_and_validate_bbcode(rendered)
    report["template_id"] = tpl["id"]
    report["template_name"] = tpl["name"]
    if "notice" in tpl:
        report["notice"] = tpl["notice"]
    return report
