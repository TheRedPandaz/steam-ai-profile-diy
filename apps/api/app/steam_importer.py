from __future__ import annotations

import html
import re
import xml.etree.ElementTree as ET
from typing import Any

import httpx


PRESET_BACKGROUNDS: list[dict[str, Any]] = [
    {
        "id": "nebula-violet",
        "name": "星云紫绿 · 透明主题风",
        "tag": "二次元 / 透明融图",
        "theme_name": "GameProfile_Transparent",
        "is_transparent_theme": True,
        "accent_color": "#a855f7",
        "secondary_color": "#10b981",
        "css_gradient": "radial-gradient(circle at 20% 35%, rgba(16,185,129,0.55), transparent 45%), radial-gradient(circle at 78% 60%, rgba(192,38,211,0.6), transparent 50%), radial-gradient(circle at 50% 20%, rgba(59,7,100,0.9), #07050f 85%)",
        "background_url": "",
    },
    {
        "id": "cyber-neon",
        "name": "赛博霓虹 · 暗夜青粉",
        "tag": "赛博朋克 / 霓虹",
        "theme_name": "CyberNeonTheme",
        "is_transparent_theme": True,
        "accent_color": "#06b6d4",
        "secondary_color": "#f43f5e",
        "css_gradient": "radial-gradient(circle at 15% 25%, rgba(6,182,212,0.55), transparent 45%), radial-gradient(circle at 85% 75%, rgba(244,63,94,0.55), transparent 45%), linear-gradient(135deg, #050816 0%, #0f172a 50%, #1e1b4b 100%)",
        "background_url": "",
    },
    {
        "id": "obsidian-minimal",
        "name": "极简暗黑 · 电影留白",
        "tag": "极简 / 黑白红",
        "theme_name": "MidnightTheme",
        "is_transparent_theme": False,
        "accent_color": "#e5e7eb",
        "secondary_color": "#ef4444",
        "css_gradient": "radial-gradient(circle at 50% 0%, rgba(239,68,68,0.22), transparent 55%), linear-gradient(180deg, #111318 0%, #090a0d 100%)",
        "background_url": "",
    },
]


def normalize_steam_url(raw_input: str) -> str:
    value = raw_input.strip()
    if not value:
        raise ValueError("请输入 Steam 个人资料链接、SteamID64 或自定义 ID")
    # 剥离 URL 里的 ?query 和 #hash，避免拼接 /?l=schinese 时产生非法 URL
    value = value.split("#", 1)[0].split("?", 1)[0].strip().rstrip("/")
    if value.startswith("http://") or value.startswith("https://"):
        # 去掉末尾多余的 /home 等子路径
        m = re.match(r"^(https?://steamcommunity\.com/(?:profiles/\d{17}|id/[^/]+))", value, re.I)
        return m.group(1) if m else value
    if re.fullmatch(r"\d{17}", value):
        return f"https://steamcommunity.com/profiles/{value}"
    cleaned = value.strip("/")
    if cleaned.startswith("profiles/") or cleaned.startswith("id/"):
        return f"https://steamcommunity.com/{cleaned}"
    return f"https://steamcommunity.com/id/{cleaned}"


def _extract_regex(pattern: str, text: str, default: str = "") -> str:
    match = re.search(pattern, text, re.S | re.I)
    return html.unescape(match.group(1)).strip() if match else default


async def import_steam_profile(raw_input: str) -> dict[str, Any]:
    """抓取公开 Steam 个人资料的 XML 与主页 HTML，提取预览与融图所需元数据。"""
    base_url = normalize_steam_url(raw_input)
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }

    steam_id = ""
    persona_name = ""
    avatar_url = ""
    summary_raw = ""
    location = ""
    level = 10
    background_url = ""
    background_video_url = ""
    avatar_frame_url = ""
    is_transparent_theme = False
    theme_name = "DefaultTheme"
    warnings: list[str] = []

    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True, headers=headers) as client:
        # 1. XML 接口：结构稳定，便于拿 steamID64 / 昵称 / 头像 / 简介
        try:
            xml_resp = await client.get(f"{base_url}/?xml=1")
            if xml_resp.status_code == 200 and "<profile>" in xml_resp.text:
                root = ET.fromstring(xml_resp.text)
                steam_id = (root.findtext("steamID64") or "").strip()
                persona_name = (root.findtext("steamID") or "").strip()
                avatar_url = (root.findtext("avatarFull") or "").strip()
                summary_raw = (root.findtext("summary") or "").strip()
                location = (root.findtext("location") or "").strip()
        except Exception as exc:
            warnings.append(f"XML 解析回退：{exc.__class__.__name__}")

        # 2. 主页 HTML：抓取背景、动态视频背景、头像框、等级、透明主题
        try:
            html_resp = await client.get(f"{base_url}/?l=schinese")
            if html_resp.status_code == 200:
                page = html_resp.text
                if not steam_id:
                    steam_id = _extract_regex(r'"steamid"\s*:\s*"(\d{17})"', page)
                if not persona_name:
                    persona_name = _extract_regex(r'"personaname"\s*:\s*"([^"]+)"', page)
                level_str = _extract_regex(r'class="friendPlayerLevelNum">(\d+)<', page)
                if level_str.isdigit():
                    level = int(level_str)

                # 动态背景 <video>
                vid_match = re.search(
                    r'profile_animated_background.*?<source[^>]+src="([^"]+\.(?:webm|mp4)[^"]*)"',
                    page,
                    re.S | re.I,
                )
                if vid_match:
                    background_video_url = html.unescape(vid_match.group(1))

                # 静态背景 background-image: url(...)
                bg_match = re.search(
                    r'class="no_header profile_page[^"]*"[^>]*style="[^"]*background-image:\s*url\(\s*[\'"]?([^\'")]+)[\'"]?\s*\)',
                    page,
                    re.S | re.I,
                )
                if not bg_match:
                    bg_match = re.search(
                        r'profile_background_image_content[^>]*style="[^"]*background-image:\s*url\(\s*[\'"]?([^\'")]+)[\'"]?\s*\)',
                        page,
                        re.S | re.I,
                    )
                if bg_match:
                    background_url = html.unescape(bg_match.group(1))

                # 头像框
                frame_match = re.search(
                    r'class="profile_avatar_frame">\s*<img[^>]+src="([^"]+)"',
                    page,
                    re.S | re.I,
                )
                if frame_match:
                    avatar_frame_url = html.unescape(frame_match.group(1))

                # 主题类名检测
                theme_match = re.search(r'(GameProfile(?:_\d+_\d+)?_?Theme|[A-Za-z]+Theme)', page)
                if theme_match:
                    theme_name = theme_match.group(1)
                if "GameProfile" in page or "rgba(255, 255, 255, 0)" in page:
                    is_transparent_theme = True
        except Exception as exc:
            warnings.append(f"HTML 解析失败：{exc.__class__.__name__}")

    if not persona_name:
        raise ValueError(
            "未能读取该 Steam 个人资料（可能为私密资料、ID 不存在或当前网络访问 steamcommunity.com 受限）。"
            "你也可以直接安装并点击 MV3 浏览器插件中的「采集当前主页」，或使用内置预设体验。"
        )

    return {
        "steam_id": steam_id or "unknown",
        "persona_name": persona_name,
        "location": location,
        "avatar_url": avatar_url,
        "avatar_frame_url": avatar_frame_url,
        "level": level,
        "summary_raw": summary_raw,
        "background_url": background_url,
        "background_video_url": background_video_url,
        "is_transparent_theme": is_transparent_theme,
        "theme_name": theme_name,
        "source": "steam_public",
        "warnings": warnings,
    }
