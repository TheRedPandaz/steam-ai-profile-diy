from __future__ import annotations

import re

import httpx
from fastapi.responses import HTMLResponse

from .steam_importer import normalize_steam_url

# 注入到真实 Steam 个人资料镜像页的交互式侦测 + 实时编辑引擎：
# 1. 自动扫描页面中的 6 大核心元素（背景、特殊透明主题、头像框、头像、展柜作品、个人简介），
#    智能判定每一项属于「Steam 商店/市场购买」还是「玩家自定义上传/DIY」，并提取 Steam AppID 与点数商店直达链接；
# 2. 开启元素点选模式后，鼠标悬停即高亮外框并显示来源徽章，点击即可在右侧检查器中查看详情或直接替换编辑；
# 3. 接收父窗口 SDIY_LIVE_PATCH，毫秒级实时覆盖展柜/背景/简介。
MIRROR_BRIDGE_SCRIPT = r"""
<style id="sdiy-mirror-base">
  #global_header, .responsive_header, #footer, #footer_spacer, .profile_comment_area, .profile_awards_section {
    display: none !important;
  }
  body {
    overflow-x: hidden !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  .responsive_page_content {
    padding-top: 0 !important;
  }
  .sdiy-live-slot {
    position: relative !important;
    overflow: hidden !important;
    display: block !important;
    border-radius: 2px;
  }
  .sdiy-live-slot img.sdiy-fg-layer {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    transition: transform 0.06s linear;
  }
  .sdiy-live-slot img.sdiy-composed-layer {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .sdiy-dual-wrap {
    display: flex !important;
    gap: 9px !important;
    align-items: flex-start !important;
    width: 615px !important;
  }
  /* 交互式元素点选高亮框 */
  body.sdiy-inspect-on [data-sdiy-part] {
    cursor: pointer !important;
    transition: outline-color 0.12s ease, box-shadow 0.12s ease;
  }
  body.sdiy-inspect-on [data-sdiy-part]:hover {
    outline: 2px dashed #38bdf8 !important;
    outline-offset: 2px !important;
    box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.18) !important;
  }
  [data-sdiy-selected="true"] {
    outline: 2px solid #818cf8 !important;
    outline-offset: 3px !important;
    box-shadow: 0 0 0 5px rgba(129, 140, 248, 0.28) !important;
  }
  #sdiy-hover-badge {
    position: fixed;
    z-index: 2147483647;
    pointer-events: none;
    display: none;
    padding: 4px 9px;
    border-radius: 999px;
    background: rgba(15, 18, 28, 0.94);
    color: #f8fafc;
    border: 1px solid rgba(129, 140, 248, 0.65);
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
    font-size: 11px;
    font-weight: 600;
    box-shadow: 0 8px 24px rgba(0,0,0,0.55);
    white-space: nowrap;
  }
</style>
<div id="sdiy-hover-badge"></div>
<script>
(function () {
  document.body.classList.add('sdiy-inspect-on');
  const badgeEl = document.getElementById('sdiy-hover-badge');

  // 禁止 iframe 内部点击跳转到外部页面
  document.addEventListener('click', function (e) {
    const a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (a) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  let origSummaryHTML = null;
  let origShowcaseHTML = null;
  let origShowcaseEl = null;
  let origBgStyle = null;
  let origBodyClass = document.body.className;
  let inspectEnabled = true;

  function extractAppIdFromUrl(url) {
    if (!url) return null;
    const m = url.match(/\/(?:items|apps)\/(\d+)\//i);
    return m ? m[1] : null;
  }

  function classifyAssetUrl(url, kind) {
    if (!url) {
      return { originType: 'default', originLabel: 'Steam 默认样式', appId: null, shopUrl: null };
    }
    const lower = url.toLowerCase();
    const appId = extractAppIdFromUrl(url);
    if (
      lower.includes('/community_assets/images/items/') ||
      lower.includes('/economy/profilebackground/items/') ||
      lower.includes('/steamcommunity/public/images/items/')
    ) {
      return {
        originType: 'steam_shop',
        originLabel: kind === 'background' ? 'Steam 点数商店 / 市场背景' : 'Steam 点数商店购买物品',
        appId,
        shopUrl: appId ? 'https://store.steampowered.com/points/shop/app/' + appId : 'https://store.steampowered.com/points/shop/',
      };
    }
    if (lower.includes('steamuserimages') || lower.includes('/ugc/') || lower.includes('/avatars/')) {
      return {
        originType: 'custom_diy',
        originLabel: '玩家自定义上传 / DIY',
        appId: null,
        shopUrl: null,
      };
    }
    return {
      originType: 'steam_shop',
      originLabel: 'Steam 平台资源',
      appId,
      shopUrl: appId ? 'https://store.steampowered.com/points/shop/app/' + appId : null,
    };
  }

  function findShowcaseContainer() {
    if (origShowcaseEl && document.body.contains(origShowcaseEl)) return origShowcaseEl;
    const candidates = [
      document.querySelector('.profile_customization.myart .showcase_content_bg'),
      document.querySelector('.profile_customization .screenshot_showcase'),
      document.querySelector('.profile_customization .showcase_content_bg'),
      document.querySelector('.profile_leftcol .profile_customization'),
    ];
    for (const el of candidates) {
      if (el) {
        origShowcaseEl = el;
        origShowcaseHTML = el.innerHTML;
        return el;
      }
    }
    return null;
  }

  // 扫描并标记真实页面中所有可识别元素
  const detectedParts = {};

  function scanAndTagParts() {
    // 1. 头像框
    const frameEl = document.querySelector('.profile_avatar_frame');
    const frameImg = frameEl ? frameEl.querySelector('img') : null;
    if (frameEl && frameImg && frameImg.src) {
      frameEl.setAttribute('data-sdiy-part', 'avatar_frame');
      const cls = classifyAssetUrl(frameImg.src, 'avatar_frame');
      detectedParts.avatar_frame = {
        id: 'avatar_frame',
        title: '头像框 (Avatar Frame)',
        originType: 'steam_shop',
        originLabel: 'Steam 点数商店购买物品',
        appId: cls.appId,
        shopUrl: cls.shopUrl || 'https://store.steampowered.com/points/shop/c/avatar',
        assetUrl: frameImg.src,
        editable: false,
        hint: '头像框属于 Steam 点数商店物品，无法通过外部直接上传替换；可点击直达对应游戏点数商店获取同款。',
      };
    }

    // 2. 头像
    const avatarWrap = document.querySelector('.playerAvatar.profile_header_size');
    const avatarImgs = avatarWrap ? Array.from(avatarWrap.querySelectorAll('img')).filter((i) => !i.closest('.profile_avatar_frame')) : [];
    const avatarImg = avatarImgs[avatarImgs.length - 1];
    if (avatarWrap && avatarImg) {
      avatarWrap.setAttribute('data-sdiy-part', 'avatar');
      const cls = classifyAssetUrl(avatarImg.src, 'avatar');
      detectedParts.avatar = {
        id: 'avatar',
        title: '个人头像 (Avatar)',
        originType: cls.originType,
        originLabel: cls.originType === 'steam_shop' ? 'Steam 点数商店动态头像' : '玩家自定义上传头像',
        appId: cls.appId,
        shopUrl: cls.shopUrl,
        assetUrl: avatarImg.src,
        editable: false,
        hint: cls.originType === 'steam_shop'
          ? '检测到动态/商店头像资源，可前往 Steam 点数商店获取。'
          : '玩家自行上传的静态头像（184×184），可在 Steam 资料编辑页更换。',
      };
    }

    // 3. 个人简介
    const summaryEl = document.querySelector('.profile_summary');
    if (summaryEl) {
      summaryEl.setAttribute('data-sdiy-part', 'summary');
      const hasEmoticon = !!summaryEl.querySelector('img.emoticon');
      const hasSpoiler = !!summaryEl.querySelector('.bb_spoiler');
      detectedParts.summary = {
        id: 'summary',
        title: '个人简介 (Summary & BBCode)',
        originType: 'custom_diy',
        originLabel: '玩家自定义 DIY 文本',
        appId: null,
        shopUrl: null,
        assetUrl: '',
        editable: true,
        textPreview: (summaryEl.innerText || '').trim().slice(0, 140),
        hint: '支持 Steam BBCode（[h1] 蓝色大字、[spoiler] 黑幕）与已拥有表情。' + (hasEmoticon ? ' 检测到使用 Steam 表情。' : '') + (hasSpoiler ? ' 检测到剧透黑幕。' : ''),
      };
    }

    // 4. 展柜作品
    const scEl = findShowcaseContainer();
    if (scEl) {
      scEl.setAttribute('data-sdiy-part', 'showcase');
      const scImg = scEl.querySelector('img');
      const src = scImg ? scImg.src : '';
      const cls = classifyAssetUrl(src, 'showcase');
      const isWorkshop = !!scEl.closest('.myworkshop_showcase');
      detectedParts.showcase = {
        id: 'showcase',
        title: isWorkshop ? '创意工坊展柜 (Workshop)' : '艺术作品展柜 (Artwork Showcase)',
        originType: 'custom_diy',
        originLabel: '玩家自定义上传展柜图',
        appId: cls.appId,
        shopUrl: null,
        assetUrl: src,
        editable: true,
        dimensions: scImg ? `${scImg.naturalWidth || Math.round(scImg.clientWidth)}×${scImg.naturalHeight || Math.round(scImg.clientHeight)}` : '630px',
        hint: '展柜长图由玩家自行制作上传（630px 精选或 506+9+100px 双联）。你可以直接在右侧上传新立绘、AI 抠图融色并实时预览替换效果！',
      };
    }

    // 5. 徽章
    const badgeBox = document.querySelector('.profile_header_badge');
    if (badgeBox) {
      badgeBox.setAttribute('data-sdiy-part', 'badge');
      const bImg = badgeBox.querySelector('img');
      const bName = badgeBox.querySelector('.favorite_badge_description .name');
      const bXp = badgeBox.querySelector('.favorite_badge_description .xp');
      const bLink = badgeBox.querySelector('a.favorite_badge_link, a');
      const bHref = bLink ? bLink.getAttribute('href') || '' : '';
      const hrefAppMatch = bHref.match(/\/gamecards\/(\d+)/i);
      const badgeAppId = (hrefAppMatch && hrefAppMatch[1]) || (bImg ? extractAppIdFromUrl(bImg.src) : null);
      const badgeRealName = bName ? bName.textContent.trim() : '';
      const badgeXpText = bXp ? bXp.textContent.trim() : '';
      detectedParts.badge = {
        id: 'badge',
        title: '展示徽章 (Featured Badge)',
        assetName: badgeRealName || 'Steam 徽章',
        extraMeta: badgeXpText,
        originType: 'steam_shop',
        originLabel: 'Steam 集换式卡牌 / 市场合成徽章',
        appId: badgeAppId,
        marketUrl: badgeAppId
          ? 'https://steamcommunity.com/market/search?appid=753&category_753_Game%5B%5D=tag_app_' + badgeAppId + '&category_753_cardborder%5B%5D=tag_cardborder_0'
          : 'https://steamcommunity.com/market/search?appid=753&q=' + encodeURIComponent(badgeRealName || 'Trading Card'),
        shopUrl: badgeAppId
          ? 'https://steamcommunity.com/my/gamecards/' + badgeAppId + '/'
          : 'https://steamcommunity.com/my/badges/',
        assetUrl: bImg ? bImg.src : '',
        textPreview: badgeRealName,
        editable: false,
        hint: '徽章通过收集该游戏的集换式卡牌合成获得；点击下方按钮可直接跳转到 Steam 社区市场该游戏的卡牌列表购买合成。',
      };
    }

    // 6. 背景与特殊透明主题（挂在主容器外围）
    const pageEl = document.querySelector('.no_header.profile_page') || document.body;
    pageEl.setAttribute('data-sdiy-part', 'background');
    const vidSource = document.querySelector('.profile_animated_background video source, .profile_animated_background video');
    const styleBg = window.getComputedStyle(pageEl).backgroundImage || '';
    const bgMatch = styleBg.match(/url\(["']?([^"')]+)["']?\)/);
    const bgAssetUrl = (vidSource && (vidSource.src || vidSource.getAttribute('src'))) || (bgMatch ? bgMatch[1] : '');
    const bgCls = classifyAssetUrl(bgAssetUrl, 'background');
    const isTransparent =
      document.body.className.includes('GameProfile') ||
      window.getComputedStyle(document.body).getPropertyValue('--gradient-background').includes('rgba(255, 255, 255, 0)');
    const themeAppMatch = document.body.className.match(/GameProfile_(\d+)_/);
    const themeAppId = themeAppMatch ? themeAppMatch[1] : (isTransparent ? '534380' : null);

    detectedParts.background = {
      id: 'background',
      title: vidSource ? '动态个人资料背景 (Animated BG)' : '静态 / 平铺资料背景 (Background)',
      assetName: vidSource ? '动态资料背景 (WebM/MP4)' : '个人资料背景',
      originType: bgAssetUrl ? 'steam_shop' : 'default',
      originLabel: bgAssetUrl ? 'Steam 点数商店 / 社区市场背景' : '默认深色背景',
      appId: bgCls.appId,
      marketUrl: bgCls.appId
        ? 'https://steamcommunity.com/market/search?appid=753&category_753_Game%5B%5D=tag_app_' + bgCls.appId + '&category_753_item_class%5B%5D=tag_item_class_3'
        : null,
      shopUrl: bgCls.shopUrl || 'https://store.steampowered.com/points/shop/c/backgrounds',
      assetUrl: bgAssetUrl,
      editable: true,
      hint: 'Steam 背景可在社区市场购买（静态）或在点数商店兑换（静态/动态）；点击下方按钮可直达对应游戏市场或点数商店。',
    };

    detectedParts.theme = {
      id: 'theme',
      title: isTransparent ? '特殊透明个人资料主题 (Special Profile)' : '个人资料配色主题 (Profile Theme)',
      assetName: isTransparent ? 'Special Profile 透明主题包' : '默认个人资料主题',
      originType: isTransparent ? 'steam_shop' : 'default',
      originLabel: isTransparent ? 'Steam 点数商店特殊资料包' : 'Steam 内置配色主题',
      appId: themeAppId,
      marketUrl: null,
      shopUrl: themeAppId
        ? 'https://store.steampowered.com/points/shop/app/' + themeAppId
        : 'https://store.steampowered.com/points/shop/c/profilebundles',
      assetUrl: '',
      editable: false,
      hint: isTransparent
        ? '检测到透明/特殊个人资料样式（如 Dying Light 2 10,000 点数包），装备后可再换回自己的背景与头像，保留透明骨架。'
        : '当前为常规不透明主题卡片；如需半透明玻璃质感，可在点数商店兑换 Dying Light 2 等 Special Profile。',
    };

    window.parent.postMessage({ type: 'SDIY_PARTS_DETECTED', parts: Object.values(detectedParts) }, '*');
  }

  function highlightSelected(partId) {
    document.querySelectorAll('[data-sdiy-selected="true"]').forEach((el) => el.removeAttribute('data-sdiy-selected'));
    if (!partId) return;
    const target = document.querySelector('[data-sdiy-part="' + partId + '"]');
    if (target) target.setAttribute('data-sdiy-selected', 'true');
  }

  document.addEventListener('mousemove', function (e) {
    if (!inspectEnabled) {
      badgeEl.style.display = 'none';
      return;
    }
    const target = e.target && e.target.closest ? e.target.closest('[data-sdiy-part]') : null;
    if (!target) {
      badgeEl.style.display = 'none';
      return;
    }
    const pid = target.getAttribute('data-sdiy-part');
    const info = detectedParts[pid];
    if (!info) return;
    const tag = info.originType === 'steam_shop' ? '🛒 Steam商店' : info.originType === 'custom_diy' ? '🎨 自定义DIY' : '⚙ 默认';
    badgeEl.textContent = tag + ' · ' + info.title;
    badgeEl.style.left = Math.min(window.innerWidth - 260, e.clientX + 14) + 'px';
    badgeEl.style.top = Math.max(12, e.clientY - 30) + 'px';
    badgeEl.style.display = 'block';
  });

  document.addEventListener('click', function (e) {
    if (!inspectEnabled) return;
    const target = e.target && e.target.closest ? e.target.closest('[data-sdiy-part]') : null;
    if (!target) return;
    const pid = target.getAttribute('data-sdiy-part');
    const info = detectedParts[pid];
    if (!info) return;
    highlightSelected(pid);
    window.parent.postMessage({ type: 'SDIY_ELEMENT_SELECTED', part: info }, '*');
  }, true);

  function renderBbcodeToSteamHtml(raw) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc(raw)
      .replace(/\[h1\](.*?)\[\/h1\]/gi, '<div style="font-size:17px;color:#57cbde;margin-bottom:4px;font-weight:500;">$1</div>')
      .replace(/\[b\](.*?)\[\/b\]/gi, '<b>$1</b>')
      .replace(/\[i\](.*?)\[\/i\]/gi, '<i>$1</i>')
      .replace(/\[u\](.*?)\[\/u\]/gi, '<u>$1</u>')
      .replace(/\[strike\](.*?)\[\/strike\]/gi, '<s>$1</s>')
      .replace(/\[spoiler\](.*?)\[\/spoiler\]/gi, '<span class="bb_spoiler"><span>$1</span></span>')
      .replace(/\n/g, '<br/>');
  }

  window.addEventListener('message', function (event) {
    const msg = event.data;
    if (!msg) return;

    if (msg.type === 'SDIY_SELECT_PART') {
      highlightSelected(msg.partId);
      return;
    }

    if (msg.type === 'SDIY_TOGGLE_INSPECT') {
      inspectEnabled = Boolean(msg.enabled);
      document.body.classList.toggle('sdiy-inspect-on', inspectEnabled);
      if (!inspectEnabled) badgeEl.style.display = 'none';
      return;
    }

    if (msg.type !== 'SDIY_LIVE_PATCH') return;
    const p = msg.payload || {};

    if (p.showOriginal) {
      if (origShowcaseEl && origShowcaseHTML !== null) origShowcaseEl.innerHTML = origShowcaseHTML;
      const sumEl = document.querySelector('.profile_summary');
      if (sumEl && origSummaryHTML !== null) sumEl.innerHTML = origSummaryHTML;
      const pageEl = document.querySelector('.no_header.profile_page') || document.body;
      if (origBgStyle !== null) pageEl.setAttribute('style', origBgStyle);
      document.body.className = origBodyClass;
      return;
    }

    const pageEl = document.querySelector('.no_header.profile_page') || document.body;
    if (origBgStyle === null) origBgStyle = pageEl.getAttribute('style') || '';
    if (p.overrideBgImage) {
      pageEl.style.backgroundImage = 'url("' + p.overrideBgImage + '")';
      pageEl.style.backgroundSize = '1920px auto';
      pageEl.style.backgroundPosition = 'center top';
      pageEl.style.backgroundRepeat = 'no-repeat';
    } else if (p.overrideBgGradient) {
      pageEl.style.backgroundImage = p.overrideBgGradient;
      pageEl.style.backgroundSize = 'cover';
      pageEl.style.backgroundRepeat = 'no-repeat';
    } else {
      pageEl.setAttribute('style', origBgStyle);
    }

    if (p.overrideSummary && p.summaryBbcode) {
      const sumEl = document.querySelector('.profile_summary');
      if (sumEl) {
        if (origSummaryHTML === null) origSummaryHTML = sumEl.innerHTML;
        sumEl.innerHTML = renderBbcodeToSteamHtml(p.summaryBbcode);
      }
    } else if (origSummaryHTML !== null) {
      const sumEl = document.querySelector('.profile_summary');
      if (sumEl) sumEl.innerHTML = origSummaryHTML;
    }

    const hasCustomArt = Boolean((p.composedPreviews && p.composedPreviews.length > 0) || p.fgPreviewUrl);
    const scEl = findShowcaseContainer();
    if (scEl) {
      if (!hasCustomArt) {
        if (origShowcaseHTML !== null) scEl.innerHTML = origShowcaseHTML;
      } else {
        const h = Number(p.height || 820);
        const mode = p.showcaseMode || 'featured';
        const composed = p.composedPreviews || [];

        if (mode === 'featured') {
          const main = composed.find((x) => x.id === 'featured_main');
          if (main) {
            scEl.innerHTML =
              '<div class="sdiy-live-slot" style="width:630px;height:' + h + 'px;margin:0 auto;">' +
              '<img class="sdiy-composed-layer" src="' + main.data_url + '" />' +
              '</div>';
          } else if (p.fgPreviewUrl) {
            const tf = 'translate(' + (p.fgOffsetX || 0) + 'px,' + (p.fgOffsetY || 0) + 'px) scale(' + (p.fgScale || 1) + ')';
            scEl.innerHTML =
              '<div class="sdiy-live-slot" style="width:630px;height:' + h + 'px;margin:0 auto;background:transparent;">' +
              '<img class="sdiy-fg-layer" style="transform:' + tf + ';" src="' + p.fgPreviewUrl + '" />' +
              '</div>';
          }
        } else {
          const left = composed.find((x) => x.id === 'artwork_left');
          const right = composed.find((x) => x.id === 'artwork_right');
          if (left && right) {
            scEl.innerHTML =
              '<div class="sdiy-dual-wrap" style="margin:0 auto;">' +
              '<div class="sdiy-live-slot" style="width:506px;height:' + h + 'px;"><img class="sdiy-composed-layer" src="' + left.data_url + '" /></div>' +
              '<div class="sdiy-live-slot" style="width:100px;height:' + h + 'px;"><img class="sdiy-composed-layer" src="' + right.data_url + '" /></div>' +
              '</div>';
          } else if (p.fgPreviewUrl) {
            const tf = 'translate(' + (p.fgOffsetX || 0) + 'px,' + (p.fgOffsetY || 0) + 'px) scale(' + (p.fgScale || 1) + ')';
            scEl.innerHTML =
              '<div class="sdiy-dual-wrap" style="margin:0 auto;">' +
              '<div class="sdiy-live-slot" style="width:506px;height:' + h + 'px;"><img class="sdiy-fg-layer" style="transform:' + tf + ';" src="' + p.fgPreviewUrl + '" /></div>' +
              '<div class="sdiy-live-slot" style="width:100px;height:' + h + 'px;border:1px dashed rgba(255,255,255,0.25);display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:11px;">100px</div>' +
              '</div>';
          }
        }
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAndTagParts);
  } else {
    scanAndTagParts();
  }
  window.parent.postMessage({ type: 'SDIY_MIRROR_READY' }, '*');
})();
</script>
"""


async def fetch_steam_profile_mirror_html(raw_query: str) -> HTMLResponse:
    """抓取真实 Steam 个人资料页完整 HTML，补全静态资源域名并注入元素侦测与实时编辑桥接脚本。"""
    base_url = normalize_steam_url(raw_query)
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }

    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=headers) as client:
        resp = await client.get(f"{base_url}/?l=schinese")
        if resp.status_code != 200:
            return HTMLResponse(
                content=f"<body style='background:#0b0e14;color:#e2e8f0;font-family:sans-serif;padding:40px;'>无法加载 Steam 页面（HTTP {resp.status_code}）</body>",
                status_code=resp.status_code,
            )
        page_html = resp.text

    page_html = re.sub(r"<script[^>]*>.*?</script>", "", page_html, flags=re.S | re.I)

    if "<head>" in page_html.lower():
        page_html = re.sub(
            r"(<head[^>]*>)",
            lambda m: m.group(1) + '<base href="https://steamcommunity.com/" target="_self">',
            page_html,
            count=1,
            flags=re.I,
        )
    else:
        page_html = '<base href="https://steamcommunity.com/" target="_self">' + page_html

    if "</body>" in page_html.lower():
        page_html = re.sub(
            r"(</body>)",
            lambda m: MIRROR_BRIDGE_SCRIPT + m.group(1),
            page_html,
            count=1,
            flags=re.I,
        )
    else:
        page_html += MIRROR_BRIDGE_SCRIPT

    return HTMLResponse(
        content=page_html,
        headers={
            "Cache-Control": "no-store",
            "X-Frame-Options": "SAMEORIGIN",
        },
    )
