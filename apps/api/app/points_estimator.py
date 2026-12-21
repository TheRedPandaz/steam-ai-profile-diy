from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import httpx

# 缓存按 AppID 查到的 Steam 点数商店商品目录，避免重复请求
_REWARD_CACHE: dict[str, list[dict[str, Any]]] = {}

# Steam 点数商店标准官方定价（当公开 API 无法按文件名直接命中时的兜底标准价）
DEFAULT_POINTS_BY_KIND = {
    "avatar_frame": 2000,
    "avatar_animated": 3000,
    "background_animated": 2000,
    "background_static": 500,
    "special_profile": 10000,
    "extra_showcase": 6000,
    "showcase_upgrade_step": 3000,
}

# Steam community_item_class 对应表：
# 3 = Profile Background, 8 = Special Profile/Game Profile, 14 = Avatar Frame, 15 = Animated Avatar
EXPECTED_CLASS_BY_KIND = {
    "background": {3},
    "avatar_frame": {14},
    "avatar": {15},
    "theme": {8},
}


def _extract_filename(url: str) -> str:
    if not url:
        return ""
    clean = url.split("?")[0].rstrip("/")
    return clean.rsplit("/", 1)[-1].lower()


async def _fetch_app_rewards(appid: str) -> list[dict[str, Any]]:
    if not appid or not appid.isdigit():
        return []
    if appid in _REWARD_CACHE:
        return _REWARD_CACHE[appid]

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://api.steampowered.com/ILoyaltyRewardsService/QueryRewardItems/v1/",
                params={"input_json": json.dumps({"appids": [int(appid)], "count": 100})},
            )
            if resp.status_code == 200:
                defs = resp.json().get("response", {}).get("definitions") or []
                _REWARD_CACHE[appid] = defs
                return defs
    except Exception:
        pass
    return []


def _match_reward_definition(
    defs: list[dict[str, Any]],
    kind: str,
    asset_url: str,
) -> dict[str, Any] | None:
    if not defs:
        return None
    target_file = _extract_filename(asset_url)
    target_stem = target_file.rsplit(".", 1)[0] if "." in target_file else target_file
    expected_classes = EXPECTED_CLASS_BY_KIND.get(kind, set())

    # 1. 优先通过文件名/hash 精确命中具体商品
    if target_stem and len(target_stem) >= 12:
        for d in defs:
            ci = d.get("community_item_data") or {}
            candidates = [
                ci.get("item_image_large") or "",
                ci.get("item_image_small") or "",
                ci.get("item_movie_webm") or "",
                ci.get("item_movie_mp4") or "",
                ci.get("item_movie_webm_small") or "",
                ci.get("item_movie_mp4_small") or "",
            ]
            for c in candidates:
                c_low = c.lower()
                if c_low and (c_low == target_file or c_low.startswith(target_stem)):
                    return d

    # 2. 若是 Special Profile / Theme，按 class=8 精确命中游戏资料包
    if kind == "theme":
        for d in defs:
            if d.get("community_item_class") in expected_classes:
                return d

    return None


def _compute_showcase_level(showcase_type: str, item_count: int) -> int:
    """根据页面真实展示的格子数反推展柜升级等级（Lv.1 免费，Lv.2 +3,000，Lv.3 +6,000）。"""
    if item_count <= 0:
        return 1
    if showcase_type == "workshop":
        if item_count > 10:
            return 3
        if item_count > 5:
            return 2
        return 1
    if showcase_type == "badge_collector":
        if item_count > 12:
            return 3
        if item_count > 6:
            return 2
        return 1
    if showcase_type in ("achievement", "rarest_achievement"):
        if item_count > 14:
            return 3
        if item_count > 7:
            return 2
        return 1
    return 1


async def estimate_profile_points(parts: list[dict[str, Any]]) -> dict[str, Any]:
    """
    自动统计一个 Steam 主页中所有需要花费 Steam 点数的装饰与展柜升级开销：
    - 头像框、动态头像、静态/动态背景、特殊透明资料包：优先查 Steam 官方 LoyaltyRewards API 拿精确点数与单品直达链接；
    - 额外重复展柜（>1 个同类展柜，每个 +6,000 点数）与展柜升级（Lv.2 +3,000 / Lv.3 +6,000）：按 Steam 官方点数商店统一定价核算；
    - 徽章与成就拼字游戏单独标注为市场/游戏购买项，不混入点数。
    """
    appids = sorted({str(p.get("appId")) for p in parts if p.get("appId") and str(p.get("appId")).isdigit()})
    if appids:
        await asyncio.gather(*(_fetch_app_rewards(aid) for aid in appids))

    items: list[dict[str, Any]] = []
    non_points_items: list[dict[str, Any]] = []
    showcase_type_counts: dict[str, int] = {}

    for p in parts:
        pid = str(p.get("id") or "")
        origin_type = str(p.get("originType") or "")
        app_id = str(p.get("appId") or "")
        asset_url = str(p.get("assetUrl") or "")
        title = str(p.get("title") or pid)
        defs = _REWARD_CACHE.get(app_id, []) if app_id else []

        # 1. 头像框
        if pid == "avatar_frame" and asset_url and origin_type == "steam_shop":
            matched = _match_reward_definition(defs, "avatar_frame", asset_url)
            pts = int(matched["point_cost"]) if matched and matched.get("point_cost") else DEFAULT_POINTS_BY_KIND["avatar_frame"]
            ci = (matched or {}).get("community_item_data") or {}
            item_name = ci.get("item_title") or (matched or {}).get("internal_description") or "点数商店头像框"
            defid = (matched or {}).get("defid")
            shop_url = (
                f"https://store.steampowered.com/points/shop/app/{app_id}/reward/{defid}"
                if app_id and defid
                else p.get("shopUrl") or "https://store.steampowered.com/points/shop/c/avatar"
            )
            items.append(
                {
                    "part_id": pid,
                    "category": "头像框",
                    "name": item_name,
                    "points": pts,
                    "verified": bool(matched),
                    "source_label": "官方实查" if matched else "标准价",
                    "shop_url": shop_url,
                }
            )
            continue

        # 2. 动态头像（仅点数商店物品计费，用户自传静态头像 0 点数）
        if pid == "avatar" and origin_type == "steam_shop" and asset_url:
            matched = _match_reward_definition(defs, "avatar", asset_url)
            pts = int(matched["point_cost"]) if matched and matched.get("point_cost") else DEFAULT_POINTS_BY_KIND["avatar_animated"]
            ci = (matched or {}).get("community_item_data") or {}
            item_name = ci.get("item_title") or (matched or {}).get("internal_description") or "点数商店动态头像"
            defid = (matched or {}).get("defid")
            shop_url = (
                f"https://store.steampowered.com/points/shop/app/{app_id}/reward/{defid}"
                if app_id and defid
                else p.get("shopUrl") or "https://store.steampowered.com/points/shop/c/avatar"
            )
            items.append(
                {
                    "part_id": pid,
                    "category": "动态头像",
                    "name": item_name,
                    "points": pts,
                    "verified": bool(matched),
                    "source_label": "官方实查" if matched else "标准价",
                    "shop_url": shop_url,
                }
            )
            continue

        # 3. 个人资料背景（静态 / 动态）
        if pid == "background" and asset_url and origin_type == "steam_shop":
            is_video = asset_url.lower().endswith((".webm", ".mp4"))
            matched = _match_reward_definition(defs, "background", asset_url)
            fallback_pts = DEFAULT_POINTS_BY_KIND["background_animated"] if is_video else DEFAULT_POINTS_BY_KIND["background_static"]
            pts = int(matched["point_cost"]) if matched and matched.get("point_cost") else fallback_pts
            ci = (matched or {}).get("community_item_data") or {}
            item_name = ci.get("item_title") or (matched or {}).get("internal_description") or ("动态背景" if is_video else "静态背景")
            defid = (matched or {}).get("defid")
            shop_url = (
                f"https://store.steampowered.com/points/shop/app/{app_id}/reward/{defid}"
                if app_id and defid
                else p.get("shopUrl") or "https://store.steampowered.com/points/shop/c/backgrounds"
            )
            items.append(
                {
                    "part_id": pid,
                    "category": "动态背景" if is_video else "资料背景",
                    "name": item_name,
                    "points": pts,
                    "verified": bool(matched),
                    "source_label": "官方实查" if matched else "标准价",
                    "shop_url": shop_url,
                    "note": "" if is_video else "也可在社区市场直接现金购买",
                }
            )
            continue

        # 4. 特殊透明个人资料（Special Profile / Game Profile）
        if pid == "theme" and origin_type == "steam_shop":
            matched = _match_reward_definition(defs, "theme", asset_url)
            pts = int(matched["point_cost"]) if matched and matched.get("point_cost") else DEFAULT_POINTS_BY_KIND["special_profile"]
            ci = (matched or {}).get("community_item_data") or {}
            item_name = ci.get("item_title") or (matched or {}).get("internal_description") or "特殊透明个人资料包"
            defid = (matched or {}).get("defid")
            shop_url = (
                f"https://store.steampowered.com/points/shop/app/{app_id}/reward/{defid}"
                if app_id and defid
                else p.get("shopUrl") or "https://store.steampowered.com/points/shop/c/profilebundles"
            )
            items.append(
                {
                    "part_id": pid,
                    "category": "透明资料包",
                    "name": item_name,
                    "points": pts,
                    "verified": bool(matched),
                    "source_label": "官方实查" if matched else "标准价",
                    "shop_url": shop_url,
                }
            )
            continue

        # 5. 展柜额外购买（>1 个同类展柜）& 展柜等级升级（Lv.2 / Lv.3）
        sc_type = str(p.get("showcaseType") or "")
        if sc_type:
            showcase_type_counts[sc_type] = showcase_type_counts.get(sc_type, 0) + 1
            if showcase_type_counts[sc_type] > 1:
                clean_title = re.sub(r"\s*#\d+$", "", title)
                items.append(
                    {
                        "part_id": pid,
                        "category": "额外展柜",
                        "name": f"额外「{clean_title}」槽位",
                        "points": DEFAULT_POINTS_BY_KIND["extra_showcase"],
                        "verified": True,
                        "source_label": "官方定价",
                        "shop_url": "https://store.steampowered.com/points/shop/c/profilesshowcases",
                    }
                )
            item_count = int(p.get("itemCount") or 0)
            lv = _compute_showcase_level(sc_type, item_count)
            if lv > 1:
                upgrade_pts = (lv - 1) * DEFAULT_POINTS_BY_KIND["showcase_upgrade_step"]
                clean_title = re.sub(r"\s*#\d+$", "", title)
                items.append(
                    {
                        "part_id": pid,
                        "category": "展柜升级",
                        "name": f"{clean_title} 升至 Lv.{lv}（{item_count} 格）",
                        "points": upgrade_pts,
                        "verified": True,
                        "source_label": "官方定价",
                        "shop_url": "https://store.steampowered.com/points/shop/c/profilesshowcases",
                    }
                )

        # 6. 非点数花钱项（徽章卡牌合成）单独提醒
        if pid == "badge" and p.get("assetName"):
            non_points_items.append(
                {
                    "part_id": pid,
                    "label": f"展示徽章「{p.get('assetName')}」需通过市场买卡合成",
                    "url": p.get("marketUrl") or "",
                }
            )

    total_points = sum(int(i["points"]) for i in items)
    # Steam 官方规则：商店每消费 $1 美元获得 100 点数（国区约 ¥1 ≈ 14 点数）
    usd_equiv = round(total_points / 100.0, 1)
    cny_equiv = round(total_points / 14.0)

    return {
        "total_points": total_points,
        "item_count": len(items),
        "usd_equivalent": usd_equiv,
        "cny_equivalent": cny_equiv,
        "items": items,
        "non_points_items": non_points_items,
    }
