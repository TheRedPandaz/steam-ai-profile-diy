from __future__ import annotations

import re

import httpx
from fastapi.responses import HTMLResponse

from .steam_importer import normalize_steam_url

# 注入到真实 Steam 个人资料镜像页的全槽位侦测 + 多展柜实时编辑引擎：
# 1. 自动扫描页面中的全部可定制项：背景、配色/透明主题、头像、头像框、昵称与简介、头部徽章，
#    以及页面上**每一个**真实展柜（精选艺术作品 #1/#2、双联艺术作品、创意工坊 5 连、截图、指南、自定义信息框、徽章收藏家、成就展柜）；
# 2. 支持点选任意展柜单独替换与编辑，不再只能改第一张图；
# 3. 接收父窗口 SDIY_LIVE_PATCH，毫秒级实时覆盖：多展柜（5 种图片展柜布局）、自定义信息框、头像（含 <picture>/<source> 完整覆写）、
#    头像框试穿、6 套官方 Steam 主题 + 透明毛玻璃、背景图与原始/全屏切换、昵称与简介。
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
    margin: 0 auto !important;
  }
  .sdiy-strip-wrap {
    display: flex !important;
    gap: 4px !important;
    align-items: flex-start !important;
    width: 630px !important;
    margin: 0 auto !important;
  }
  .sdiy-guide-wrap {
    display: flex !important;
    gap: 4px !important;
    align-items: flex-start !important;
    width: 612px !important;
    margin: 0 auto !important;
  }
  .sdiy-screenshot-right {
    display: flex !important;
    flex-direction: column !important;
    gap: 9px !important;
    width: 100px !important;
    flex-shrink: 0 !important;
  }
  .sdiy-tile-bg {
    width: 100%;
    height: 100%;
    background-repeat: no-repeat;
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
  .sdiy-infobox-card {
    margin-bottom: 12px;
  }
  .sdiy-infobox-body {
    font-size: 13px;
    line-height: 1.65;
    color: #c6d4df;
    word-break: break-word;
    padding: 12px 14px;
    background: rgba(0, 0, 0, 0.28);
    border-radius: 3px;
  }
  .sdiy-infobox-body pre {
    background: rgba(0, 0, 0, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 4px;
    padding: 8px 10px;
    margin: 6px 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: #a5f3fc;
    overflow-x: auto;
  }
  .sdiy-infobox-body blockquote {
    border-left: 3px solid #66c0f4;
    background: rgba(102, 192, 244, 0.08);
    margin: 6px 0;
    padding: 6px 10px;
    color: #d8e6f2;
  }
  .sdiy-frame-preset {
    position: absolute;
    inset: -8px;
    border-radius: 8px;
    pointer-events: none;
    z-index: 6;
  }
</style>
<style id="sdiy-theme-override"></style>
<div id="sdiy-hover-badge"></div>
<script>
(function () {
  document.body.classList.add('sdiy-inspect-on');
  const badgeEl = document.getElementById('sdiy-hover-badge');
  const themeStyleEl = document.getElementById('sdiy-theme-override');

  // 禁止 iframe 内部点击跳转到外部页面
  document.addEventListener('click', function (e) {
    const a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (a) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  let origSummaryHTML = null;
  let origPersonaName = null;
  let origBgStyle = null;
  let origVideoDisplay = null;
  let origBodyClass = document.body.className;
  let origAvatarHTML = null;
  let origFrameHTML = null;
  let inspectEnabled = true;

  const showcaseRegistry = {}; // partId -> { rootEl, contentEl, origHTML, defaultMode }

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
    if (lower.includes('steamuserimages') || lower.includes('steamusercontent') || lower.includes('/ugc/') || lower.includes('/avatars/')) {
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

  const detectedParts = {};

  function detectShowcaseMeta(el, idx) {
    const header = (el.querySelector('.profile_customization_header')?.textContent || '').trim();
    const lowerHeader = header.toLowerCase();
    const cls = el.className || '';
    const hasWorkshopImgs = !!el.querySelector('.workshop_showcase_item_image');
    const hasScreenshotBox = !!el.querySelector('.screenshot_showcase');

    if (lowerHeader.includes('最新动态') || lowerHeader.includes('recent activity')) {
      return null;
    }

    if (cls.includes('myart') || lowerHeader.includes('艺术作品') || lowerHeader.includes('artwork')) {
      const rightSlots = el.querySelectorAll('.screenshot_showcase_rightcol .screenshot_showcase_item');
      const isDual = rightSlots.length > 0 && !lowerHeader.includes('精选') && !lowerHeader.includes('featured');
      const contentEl = el.querySelector('.screenshot_showcase') || el.querySelector('.showcase_content_bg') || el;
      const firstImg = contentEl.querySelector('img');
      return {
        kind: 'image_showcase',
        defaultMode: isDual ? 'artwork_dual' : 'featured',
        title: (header || (isDual ? '艺术作品展柜' : '精选艺术作品展柜')) + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: '玩家自定义上传展柜图',
        editable: true,
        contentEl,
        assetUrl: firstImg ? firstImg.src : '',
        dimensions: firstImg ? `${firstImg.naturalWidth || Math.round(firstImg.clientWidth)}×${firstImg.naturalHeight || Math.round(firstImg.clientHeight)}` : (isDual ? '506+9+100px' : '630px'),
        hint: isDual
          ? '双联艺术作品展柜（左 506px + 间隙 9px + 右 100px）。点击后可单独上传立绘/切换 5 种切图模式实时替换此展柜。'
          : '精选艺术作品展柜（630px 宽单图长展柜，同一账号最多可装配 2 个）。点击后可单独替换此展柜立绘，不影响其他展柜！',
      };
    }

    if (hasWorkshopImgs || lowerHeader.includes('创意工坊') || lowerHeader.includes('workshop')) {
      const contentEl = el.querySelector('.myworkshop_showcase_content') || el.querySelector('.showcase_content_bg') || el;
      const firstImg = el.querySelector('.workshop_showcase_item_image') || contentEl.querySelector('img');
      const count = el.querySelectorAll('.workshop_showcase_item_image').length || 5;
      return {
        kind: 'image_showcase',
        defaultMode: 'workshop_5',
        title: (header || '创意工坊展柜') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: `创意工坊 ${count} 连拼接展柜`,
        editable: true,
        contentEl,
        assetUrl: firstImg ? firstImg.src : '',
        dimensions: `5×150px (总画布 766px · 检测到 ${count} 格)`,
        hint: '高颜值主页常用的 5 连横幅/长条拼接展柜（每片 150px，缝隙 4px）。可直接上传一整张图，系统自动帮你无缝切为 5 张并实时替换预览！',
      };
    }

    if (lowerHeader.includes('截图') || lowerHeader.includes('screenshot') || (hasScreenshotBox && !cls.includes('myart'))) {
      const contentEl = el.querySelector('.screenshot_showcase') || el.querySelector('.showcase_content_bg') || el;
      const firstImg = contentEl.querySelector('img');
      return {
        kind: 'image_showcase',
        defaultMode: 'screenshot_4',
        title: (header || '截图展柜') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: '玩家自定义截图展柜',
        editable: true,
        contentEl,
        assetUrl: firstImg ? firstImg.src : '',
        dimensions: '506px 主图 + 3×100px 侧格',
        hint: '截图展柜支持 506px 主图 + 右侧 3 张 100px 联动小格。上传一张图即可自动 4 分块切片，并通过 Steam 客户端截图库上传。',
      };
    }

    if (lowerHeader.includes('指南') || lowerHeader.includes('guide')) {
      const contentEl = el.querySelector('.showcase_content_bg') || el;
      const firstImg = contentEl.querySelector('img');
      return {
        kind: 'image_showcase',
        defaultMode: 'guide_4',
        title: (header || '我的指南展柜') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: '自定义 4 连指南封面',
        editable: true,
        contentEl,
        assetUrl: firstImg ? firstImg.src : '',
        dimensions: '4×150px (总宽 612px · ≤2MiB)',
        hint: '我的指南展柜在 2026-12 仍可通过官方 /sharedfiles/editguide/?appid=753 真实创建并展示 4 连横幅（单张严格 ≤2MiB）。',
      };
    }

    if (lowerHeader.includes('自定义信息框') || lowerHeader.includes('custom info box')) {
      const contentEl = el.querySelector('.showcase_content_bg') || el;
      return {
        kind: 'info_box',
        defaultMode: 'custom_info_box',
        title: (header || '自定义信息框') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: '自定义图文 / BBCode 信息框',
        editable: true,
        contentEl,
        assetUrl: '',
        textPreview: (contentEl.innerText || '').trim().slice(0, 300),
        hint: '支持最长约 8,000 字符的 BBCode、ASCII 像素边框、主机配置单和个人名片卡片，在右侧即可实时编辑与套用模板。',
      };
    }

    if (lowerHeader.includes('成就') || lowerHeader.includes('achievement')) {
      const firstImg = el.querySelector('img');
      const appId = firstImg ? extractAppIdFromUrl(firstImg.src) : null;
      return {
        kind: 'steam_showcase',
        defaultMode: null,
        title: (header || '成就展柜') + ' #' + (idx + 1),
        originType: 'steam_shop',
        originLabel: 'Steam 游戏成就拼字 / 展示',
        appId,
        shopUrl: appId ? 'https://store.steampowered.com/app/' + appId + '/' : null,
        editable: false,
        contentEl: el,
        assetUrl: firstImg ? firstImg.src : '',
        hint: appId
          ? '许多高颜值主页会用 Zup! 等字母/图标成就游戏在成就展柜里拼英文 ID 或像素画！点击下方可直达该成就所属游戏商店页。'
          : '可在 Steam「展柜管理器」中升级至等级 3（最多展示 21 枚成就），常用于字母/图标拼字装饰。',
      };
    }

    if (lowerHeader.includes('徽章') || lowerHeader.includes('badge')) {
      const firstImg = el.querySelector('img.badge_icon') || el.querySelector('img');
      const appId = firstImg ? extractAppIdFromUrl(firstImg.src) : null;
      return {
        kind: 'steam_showcase',
        defaultMode: null,
        title: (header || '徽章收藏家') + ' #' + (idx + 1),
        originType: 'steam_shop',
        originLabel: 'Steam 徽章收藏展柜',
        appId,
        marketUrl: appId ? 'https://steamcommunity.com/my/gamecards/' + appId + '/' : 'https://steamcommunity.com/my/badges/',
        shopUrl: appId ? 'https://www.steamcardexchange.net/index.php?gamepage-appid-' + appId : null,
        editable: false,
        contentEl: el,
        assetUrl: firstImg ? firstImg.src : '',
        hint: '徽章收藏家展柜可在点数商店升级展示更多同色系徽章（最多 18 枚），提升整体主页色调统一感。',
      };
    }

    return null;
  }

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
        originLabel: 'Steam 点数商店购买 / 支持实时试穿',
        appId: cls.appId,
        shopUrl: cls.shopUrl || 'https://store.steampowered.com/points/shop/c/avatar',
        assetUrl: frameImg.src,
        editable: true,
        hint: '头像框需在 Steam 点数商店兑换；你可以先在右侧试穿不同风格光环或上传边框图预览搭配效果，满意后再去点数商店购买。',
      };
    } else {
      detectedParts.avatar_frame = {
        id: 'avatar_frame',
        title: '头像框 (Avatar Frame)',
        originType: 'default',
        originLabel: '未佩戴头像框 / 支持试穿预览',
        appId: null,
        shopUrl: 'https://store.steampowered.com/points/shop/c/avatar',
        assetUrl: '',
        editable: true,
        hint: '当前未佩戴点数商店头像框；你可以在右侧开启光环试穿或上传透明边框 PNG 预览效果。',
      };
    }

    // 2. 头像（现已支持 100% 自定义上传替换 + 背景精准融图联动头像！）
    const avatarWrap = document.querySelector('.playerAvatar.profile_header_size');
    const avatarImgs = avatarWrap ? Array.from(avatarWrap.querySelectorAll('img')).filter((i) => !i.closest('.profile_avatar_frame')) : [];
    const avatarImg = avatarImgs[avatarImgs.length - 1];
    if (avatarWrap && avatarImg) {
      avatarWrap.setAttribute('data-sdiy-part', 'avatar');
      if (origAvatarHTML === null) origAvatarHTML = avatarWrap.innerHTML;
      const cls = classifyAssetUrl(avatarImg.src, 'avatar');
      detectedParts.avatar = {
        id: 'avatar',
        title: '个人头像 (Avatar · 184×184)',
        originType: cls.originType === 'steam_shop' ? 'steam_shop' : 'custom_diy',
        originLabel: cls.originType === 'steam_shop' ? '点数商店动态头像（可换自定义图）' : '玩家自定义上传头像',
        appId: cls.appId,
        shopUrl: cls.shopUrl,
        assetUrl: avatarImg.src,
        dimensions: '184×184 px',
        editable: true,
        hint: 'Steam 官方支持直接上传 184×184 自定义头像！高颜值玩法是「背景无缝联动头像」（精准裁切背景 (498,36) 区域）或搭配同色系立绘头像，右侧可直接一键生成并随包导出。',
      };
    }

    // 3. 个人简介 & 昵称
    const summaryEl = document.querySelector('.profile_summary');
    const personaEl = document.querySelector('.actual_persona_name');
    if (personaEl && origPersonaName === null) origPersonaName = personaEl.textContent.trim();
    if (summaryEl) {
      summaryEl.setAttribute('data-sdiy-part', 'summary');
      const hasEmoticon = !!summaryEl.querySelector('img.emoticon');
      const hasSpoiler = !!summaryEl.querySelector('.bb_spoiler');
      detectedParts.summary = {
        id: 'summary',
        title: '昵称与个人简介 (Info & BBCode)',
        originType: 'custom_diy',
        originLabel: '玩家自定义 DIY 文本',
        appId: null,
        shopUrl: null,
        assetUrl: '',
        editable: true,
        textPreview: (summaryEl.innerText || '').trim(),
        extraMeta: origPersonaName || '',
        hint: '支持自定义昵称与 Steam BBCode（[h1] 蓝色大字、[spoiler] 黑幕）及表情。' + (hasEmoticon ? ' 检测到 Steam 表情。' : '') + (hasSpoiler ? ' 检测到剧透黑幕。' : ''),
      };
    }

    // 4. 扫描页面上**每一个**真实展柜，分别注册可点选与独立替换
    const allShowcases = Array.from(document.querySelectorAll('.profile_leftcol .profile_customization'));
    let imageShowcaseCount = 0;
    allShowcases.forEach((scRoot, idx) => {
      const meta = detectShowcaseMeta(scRoot, idx);
      if (!meta) return;
      const partId = 'showcase_' + idx;
      scRoot.setAttribute('data-sdiy-part', partId);
      showcaseRegistry[partId] = {
        rootEl: scRoot,
        contentEl: meta.contentEl,
        origHTML: meta.contentEl ? meta.contentEl.innerHTML : scRoot.innerHTML,
        defaultMode: meta.defaultMode,
        kind: meta.kind,
      };
      if (meta.kind === 'image_showcase') imageShowcaseCount++;
      detectedParts[partId] = {
        id: partId,
        title: meta.title,
        showcaseKind: meta.kind,
        defaultShowcaseMode: meta.defaultMode,
        originType: meta.originType,
        originLabel: meta.originLabel,
        appId: meta.appId || null,
        marketUrl: meta.marketUrl || null,
        shopUrl: meta.shopUrl || null,
        assetUrl: meta.assetUrl || '',
        dimensions: meta.dimensions || undefined,
        textPreview: meta.textPreview || undefined,
        editable: meta.editable,
        hint: meta.hint,
      };
    });

    // 若页面没有图片展柜（例如低等级账号），提供默认虚拟展柜槽便于用户预览美化效果
    if (imageShowcaseCount === 0) {
      detectedParts.showcase_virtual = {
        id: 'showcase_virtual',
        title: '新增预览展柜 (到达 10 级解锁)',
        showcaseKind: 'image_showcase',
        defaultShowcaseMode: 'featured',
        originType: 'custom_diy',
        originLabel: '玩家自定义 DIY 展柜',
        editable: true,
        dimensions: '630px / 506+100 / 5连工坊 / 4连指南',
        hint: '当前主页未检测到已装配的图片展柜；你可以直接在右侧上传立绘并在画布顶部预览 5 种展柜效果。',
      };
    }

    // 5. 自定义信息框（虚拟/全局入口，即使原主页未装配也可随时打开实时插入预览）
    detectedParts.custom_info_box = {
      id: 'custom_info_box',
      title: '自定义信息框 (Custom Info Box)',
      showcaseKind: 'info_box',
      originType: 'custom_diy',
      originLabel: '自定义长文本 / 名片展柜',
      editable: true,
      dimensions: '最高 ~8,000 字符 BBCode',
      hint: '高颜值主页几乎都会配一个自定义信息框展示名片、外设配置或进度条！开启预览后会直接按 Steam 原生样式插入展柜区供实时排版。',
    };

    // 6. 头部展示徽章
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
          ? 'https://steamcommunity.com/my/gamecards/' + badgeAppId + '/'
          : 'https://steamcommunity.com/my/badges/',
        shopUrl: badgeAppId
          ? 'https://www.steamcardexchange.net/index.php?gamepage-appid-' + badgeAppId
          : 'https://steamcommunity.com/market/search?appid=753&category_753_item_class%5B%5D=tag_item_class_2',
        assetUrl: bImg ? bImg.src : '',
        textPreview: badgeRealName,
        editable: false,
        hint: '打开 Steam 官方游戏徽章页后，点击「在市场上购买剩余卡牌」即可一键批量买齐整套卡牌合成同款徽章。',
      };
    }

    // 7. 背景与展示模式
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
      title: vidSource ? '动态个人资料背景 (Animated BG)' : '个人资料背景 (Background)',
      assetName: vidSource ? '动态资料背景 (WebM/MP4)' : '个人资料背景',
      originType: bgAssetUrl ? 'steam_shop' : 'default',
      originLabel: bgAssetUrl ? 'Steam 点数商店 / 市场背景' : '默认深色背景',
      appId: bgCls.appId,
      marketUrl: bgCls.appId
        ? 'https://steamcommunity.com/market/search?appid=753&category_753_Game%5B%5D=tag_app_' + bgCls.appId + '&category_753_item_class%5B%5D=tag_item_class_3'
        : null,
      shopUrl: bgCls.shopUrl || 'https://store.steampowered.com/points/shop/c/backgrounds',
      assetUrl: bgAssetUrl,
      editable: true,
      hint: '支持上传自定义背景图试看、切换「原始大小 (1920px 居中，无缝融图必选)」与「全屏铺满」，也可直达 Steam 点数商店/社区市场。',
    };

    // 8. 配色主题与透明毛玻璃皮肤（6 套官方主题 + Special Profile 透明模式实时切换！）
    detectedParts.theme = {
      id: 'theme',
      title: isTransparent ? '特殊透明主题 (Special Profile)' : '配色主题与透明皮肤 (Theme)',
      assetName: isTransparent ? 'Special Profile 透明主题包' : (origBodyClass.match(/\b(\w+Theme)\b/)?.[1] || '默认个人资料主题'),
      originType: isTransparent ? 'steam_shop' : 'default',
      originLabel: 'Steam 官方 6 套主题 + 透明毛玻璃试穿',
      appId: themeAppId,
      marketUrl: null,
      shopUrl: themeAppId
        ? 'https://store.steampowered.com/points/shop/app/' + themeAppId
        : 'https://store.steampowered.com/points/shop/c/profilebundles',
      assetUrl: '',
      editable: true,
      hint: '可在右侧一键切换 Steam 官方 6 套免费主题（默认/夏日/午夜/钢铁/宇宙/深色模式），或实时开启「Dying Light 2 同款透明毛玻璃」预览效果！',
    };

    window.parent.postMessage({ type: 'SDIY_PARTS_DETECTED', parts: Object.values(detectedParts) }, '*');
  }

  function highlightSelected(partId) {
    document.querySelectorAll('[data-sdiy-selected="true"]').forEach((el) => el.removeAttribute('data-sdiy-selected'));
    if (!partId) return;
    const target = document.querySelector('[data-sdiy-part="' + partId + '"]');
    if (target) {
      target.setAttribute('data-sdiy-selected', 'true');
    }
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
    const tag = info.originType === 'steam_shop' ? '🛒 Steam商店' : info.originType === 'custom_diy' ? '🎨 自定义DIY' : '⚙ 可切换';
    badgeEl.textContent = tag + ' · ' + info.title;
    badgeEl.style.left = Math.min(window.innerWidth - 280, e.clientX + 14) + 'px';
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
    const esc = (s) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let html = esc(raw);
    html = html.replace(/\[code\]([\s\S]*?)\[\/code\]/gi, '<pre>$1</pre>');
    html = html.replace(/\[quote(?:=([^\]]+))?\]([\s\S]*?)\[\/quote\]/gi, function (_m, author, body) {
      return '<blockquote>' + (author ? '<div style="font-size:11px;color:#66c0f4;margin-bottom:3px;">引用 ' + author + '：</div>' : '') + body + '</blockquote>';
    });
    html = html
      .replace(/\[h1\](.*?)\[\/h1\]/gi, '<div style="font-size:17px;color:#57cbde;margin-bottom:4px;font-weight:500;">$1</div>')
      .replace(/\[h2\](.*?)\[\/h2\]/gi, '<div style="font-size:15px;color:#93c5fd;margin-bottom:3px;font-weight:500;">$1</div>')
      .replace(/\[h3\](.*?)\[\/h3\]/gi, '<div style="font-size:13px;color:#cbd5e1;margin-bottom:2px;font-weight:600;">$1</div>')
      .replace(/\[b\](.*?)\[\/b\]/gi, '<b>$1</b>')
      .replace(/\[i\](.*?)\[\/i\]/gi, '<i>$1</i>')
      .replace(/\[u\](.*?)\[\/u\]/gi, '<u>$1</u>')
      .replace(/\[strike\](.*?)\[\/strike\]/gi, '<s>$1</s>')
      .replace(/\[hr\]\[\/hr\]|\[hr\]/gi, '<hr style="border:0;border-top:1px solid rgba(255,255,255,0.12);margin:8px 0;"/>')
      .replace(/\[spoiler\](.*?)\[\/spoiler\]/gi, '<span class="bb_spoiler"><span>$1</span></span>')
      .replace(/\n/g, '<br/>');
    return html;
  }

  function applySteamTheme(themeId) {
    const knownThemes = [
      'DefaultTheme',
      'SummerTheme',
      'MidnightTheme',
      'SteelTheme',
      'CosmicTheme',
      'DarkModeTheme',
      'GameProfileTheme',
      'GameProfile_534380_54_Theme',
    ];
    if (!themeId || themeId === 'original') {
      document.body.className = origBodyClass;
      themeStyleEl.textContent = '';
      return;
    }
    const baseClasses = origBodyClass
      .split(/\s+/)
      .filter((c) => c && !knownThemes.includes(c) && !c.startsWith('GameProfile_'));
    if (themeId === 'GameProfile_Transparent') {
      document.body.className = baseClasses.concat(['GameProfileTheme', 'GameProfile_534380_54_Theme']).join(' ');
      themeStyleEl.textContent = `
        body, .profile_page {
          --gradient-right: rgba(255, 255, 255, 0) !important;
          --gradient-left: rgba(255, 255, 255, 0) !important;
          --gradient-background: rgba(255, 255, 255, 0) !important;
          --gradient-background-right: rgba(255, 255, 255, 0) !important;
          --gradient-background-left: rgba(255, 255, 255, 0) !important;
          --color-showcase-header: rgba(0, 0, 0, 0.22) !important;
          --gradient-showcase-header-left: rgba(255, 255, 255, 0) !important;
          --gradient-showcase-header-right: rgba(255, 255, 255, 0) !important;
        }
        .profile_header_bg_texture, .profile_content {
          background: rgba(10, 12, 20, 0.26) !important;
          backdrop-filter: blur(8px) !important;
        }
        .profile_customization {
          background: rgba(12, 15, 24, 0.34) !important;
          border: 1px solid rgba(255, 255, 255, 0.08) !important;
        }
        .profile_customization_header {
          background: transparent !important;
        }
      `;
    } else {
      document.body.className = baseClasses.concat([themeId]).join(' ');
      const paletteMap = {
        DefaultTheme: { bg: 'rgba(27,40,56,0.92)', card: 'rgba(20,30,44,0.88)', accent: '#66c0f4' },
        SummerTheme: { bg: 'rgba(62,38,24,0.92)', card: 'rgba(46,27,16,0.88)', accent: '#fbbf24' },
        MidnightTheme: { bg: 'rgba(13,20,44,0.93)', card: 'rgba(10,16,36,0.9)', accent: '#60a5fa' },
        SteelTheme: { bg: 'rgba(34,42,53,0.93)', card: 'rgba(26,33,42,0.9)', accent: '#cbd5e1' },
        CosmicTheme: { bg: 'rgba(28,18,52,0.92)', card: 'rgba(22,14,42,0.88)', accent: '#c084fc' },
        DarkModeTheme: { bg: 'rgba(14,14,16,0.95)', card: 'rgba(10,10,12,0.92)', accent: '#e4e4e7' },
      };
      const pal = paletteMap[themeId];
      themeStyleEl.textContent = pal
        ? `
          .profile_header_bg_texture, .profile_content { background: ${pal.bg} !important; }
          .profile_customization { background: ${pal.card} !important; }
          .profile_customization_header { color: ${pal.accent} !important; }
        `
        : '';
    }
  }

  function renderShowcaseOverrideHtml(ov) {
    const h = Number(ov.height || 820);
    const mode = ov.mode || 'featured';
    const composed = ov.composedPreviews || [];
    const fgUrl = ov.fgPreviewUrl || '';
    const tf = 'translate(' + (ov.fgOffsetX || 0) + 'px,' + (ov.fgOffsetY || 0) + 'px) scale(' + (ov.fgScale || 1) + ')';

    // 1. 精选单图 630px
    if (mode === 'featured') {
      const main = composed.find((x) => x.id === 'featured_main');
      if (main) {
        return (
          '<div class="sdiy-live-slot" style="width:630px;height:' + h + 'px;margin:0 auto;">' +
          '<img class="sdiy-composed-layer" src="' + main.data_url + '" /></div>'
        );
      }
      return (
        '<div class="sdiy-live-slot" style="width:630px;height:' + h + 'px;margin:0 auto;background:transparent;">' +
        '<img class="sdiy-fg-layer" style="transform:' + tf + ';" src="' + fgUrl + '" /></div>'
      );
    }

    // 2. 双联艺术作品 506 + 9 + 100px
    if (mode === 'artwork_dual') {
      const left = composed.find((x) => x.id === 'artwork_left');
      const right = composed.find((x) => x.id === 'artwork_right');
      if (left && right) {
        return (
          '<div class="sdiy-dual-wrap">' +
          '<div class="sdiy-live-slot" style="width:506px;height:' + h + 'px;"><img class="sdiy-composed-layer" src="' + left.data_url + '" /></div>' +
          '<div class="sdiy-live-slot" style="width:100px;height:' + h + 'px;"><img class="sdiy-composed-layer" src="' + right.data_url + '" /></div>' +
          '</div>'
        );
      }
      const bgSize = Math.round(615 * (ov.fgScale || 1)) + 'px auto';
      const bxL = Math.round(ov.fgOffsetX || 0);
      const bxR = bxL - 515;
      const by = Math.round(ov.fgOffsetY || 0);
      return (
        '<div class="sdiy-dual-wrap">' +
        '<div class="sdiy-live-slot" style="width:506px;height:' + h + 'px;background:rgba(0,0,0,0.25);">' +
        '<div class="sdiy-tile-bg" style="background-image:url(\'' + fgUrl + '\');background-size:' + bgSize + ';background-position:' + bxL + 'px ' + by + 'px;"></div></div>' +
        '<div class="sdiy-live-slot" style="width:100px;height:' + h + 'px;background:rgba(0,0,0,0.25);">' +
        '<div class="sdiy-tile-bg" style="background-image:url(\'' + fgUrl + '\');background-size:' + bgSize + ';background-position:' + bxR + 'px ' + by + 'px;"></div></div>' +
        '</div>'
      );
    }

    // 3. 创意工坊 5 连展柜 (5 × 122px 显示 / 5 × 150px 源图，缝 4px)
    if (mode === 'workshop_5') {
      const tiles = [];
      const dispH = Math.min(h, 620);
      for (let i = 1; i <= 5; i++) {
        const sl = composed.find((x) => x.id === 'workshop_' + i);
        if (sl) {
          tiles.push(
            '<div class="sdiy-live-slot" style="width:122px;height:' + dispH + 'px;flex-shrink:0;">' +
            '<img class="sdiy-composed-layer" src="' + sl.data_url + '" /></div>'
          );
        } else {
          const totalW = Math.round(630 * (ov.fgScale || 1));
          const xPos = Math.round((ov.fgOffsetX || 0) - (i - 1) * 126);
          const yPos = Math.round(ov.fgOffsetY || 0);
          tiles.push(
            '<div class="sdiy-live-slot" style="width:122px;height:' + dispH + 'px;flex-shrink:0;background:rgba(0,0,0,0.28);">' +
            '<div class="sdiy-tile-bg" style="background-image:url(\'' + fgUrl + '\');background-size:' + totalW + 'px auto;background-position:' + xPos + 'px ' + yPos + 'px;"></div></div>'
          );
        }
      }
      return '<div class="sdiy-strip-wrap">' + tiles.join('') + '</div>';
    }

    // 4. 截图展柜 4 连布局 (506 主图 + 右侧 3 × 100 竖排小格)
    if (mode === 'screenshot_4') {
      const main = composed.find((x) => x.id === 'screenshot_main');
      const s1 = composed.find((x) => x.id === 'screenshot_side_1');
      const s2 = composed.find((x) => x.id === 'screenshot_side_2');
      const s3 = composed.find((x) => x.id === 'screenshot_side_3');
      const dispH = Math.min(h, 680);
      const tileH = Math.max(60, Math.floor((dispH - 18) / 3));
      if (main && s1 && s2 && s3) {
        return (
          '<div class="sdiy-dual-wrap">' +
          '<div class="sdiy-live-slot" style="width:506px;height:' + dispH + 'px;"><img class="sdiy-composed-layer" src="' + main.data_url + '" /></div>' +
          '<div class="sdiy-screenshot-right">' +
          '<div class="sdiy-live-slot" style="width:100px;height:' + tileH + 'px;"><img class="sdiy-composed-layer" src="' + s1.data_url + '" /></div>' +
          '<div class="sdiy-live-slot" style="width:100px;height:' + tileH + 'px;"><img class="sdiy-composed-layer" src="' + s2.data_url + '" /></div>' +
          '<div class="sdiy-live-slot" style="width:100px;height:' + tileH + 'px;"><img class="sdiy-composed-layer" src="' + s3.data_url + '" /></div>' +
          '</div></div>'
        );
      }
      const bgSize = Math.round(615 * (ov.fgScale || 1)) + 'px auto';
      const bxL = Math.round(ov.fgOffsetX || 0);
      const bxR = bxL - 515;
      const by = Math.round(ov.fgOffsetY || 0);
      const rightTiles = [0, 1, 2]
        .map((idx) => {
          const ty = by - idx * (tileH + 9);
          return (
            '<div class="sdiy-live-slot" style="width:100px;height:' + tileH + 'px;background:rgba(0,0,0,0.28);">' +
            '<div class="sdiy-tile-bg" style="background-image:url(\'' + fgUrl + '\');background-size:' + bgSize + ';background-position:' + bxR + 'px ' + ty + 'px;"></div></div>'
          );
        })
        .join('');
      return (
        '<div class="sdiy-dual-wrap">' +
        '<div class="sdiy-live-slot" style="width:506px;height:' + dispH + 'px;background:rgba(0,0,0,0.28);">' +
        '<div class="sdiy-tile-bg" style="background-image:url(\'' + fgUrl + '\');background-size:' + bgSize + ';background-position:' + bxL + 'px ' + by + 'px;"></div></div>' +
        '<div class="sdiy-screenshot-right">' + rightTiles + '</div></div>'
      );
    }

    // 5. 我的指南展柜 4 连图 (4 × 150px，缝 4px，总宽 612px)
    const dispH = Math.min(h, 480);
    const guideTiles = [];
    for (let i = 1; i <= 4; i++) {
      const sl = composed.find((x) => x.id === 'guide_' + i);
      if (sl) {
        guideTiles.push(
          '<div class="sdiy-live-slot" style="width:150px;height:' + dispH + 'px;flex-shrink:0;">' +
          '<img class="sdiy-composed-layer" src="' + sl.data_url + '" /></div>'
        );
      } else {
        const totalW = Math.round(612 * (ov.fgScale || 1));
        const xPos = Math.round((ov.fgOffsetX || 0) - (i - 1) * 154);
        const yPos = Math.round(ov.fgOffsetY || 0);
        guideTiles.push(
          '<div class="sdiy-live-slot" style="width:150px;height:' + dispH + 'px;flex-shrink:0;background:rgba(0,0,0,0.28);">' +
          '<div class="sdiy-tile-bg" style="background-image:url(\'' + fgUrl + '\');background-size:' + totalW + 'px auto;background-position:' + xPos + 'px ' + yPos + 'px;"></div></div>'
        );
      }
    }
    return '<div class="sdiy-guide-wrap">' + guideTiles.join('') + '</div>';
  }

  function applyAvatarAndFrame(p) {
    const avatarWrap = document.querySelector('.playerAvatar.profile_header_size');
    if (!avatarWrap) return;
    if (origAvatarHTML === null) origAvatarHTML = avatarWrap.innerHTML;

    const hasCustomAv = Boolean(p.avatarOverrideUrl || p.avatarMatchBg);
    const hasCustomFrame = Boolean(p.avatarFrameOverrideUrl || (p.avatarFramePreset && p.avatarFramePreset !== 'original'));

    if (!hasCustomAv && !hasCustomFrame) {
      avatarWrap.innerHTML = origAvatarHTML;
      return;
    }

    // 先还原再打补丁，确保切回时干净无残留
    avatarWrap.innerHTML = origAvatarHTML;

    if (hasCustomAv) {
      const targetSrc = p.avatarOverrideUrl || '';
      const avScale = Number(p.avatarScale || 1);
      const avOx = Number(p.avatarOffsetX || 0);
      const avOy = Number(p.avatarOffsetY || 0);

      // 完整覆写 <picture>/<source srcset> 与 <img>（Steam 头像采用 <picture>，只改 img.src 会无效）
      avatarWrap.querySelectorAll('picture source').forEach((s) => {
        if (targetSrc) s.setAttribute('srcset', targetSrc);
      });
      const imgs = Array.from(avatarWrap.querySelectorAll('img')).filter((i) => !i.closest('.profile_avatar_frame'));
      imgs.forEach((img) => {
        if (targetSrc) {
          img.src = targetSrc;
          img.removeAttribute('srcset');
          img.style.objectFit = 'cover';
          img.style.width = '100%';
          img.style.height = '100%';
          img.style.transform = 'translate(' + avOx + 'px,' + avOy + 'px) scale(' + avScale + ')';
        } else if (p.avatarMatchBg) {
          // 实时模拟背景融图联动头像效果：在 1920px 基准上取 (498, 36) 坐标对齐
          const bgCandidates = [
            document.querySelector('.no_header.profile_page'),
            document.querySelector('.profile_page.has_profile_background'),
            document.querySelector('.profile_background_image_content'),
            document.body,
          ];
          let resolvedBg = p.overrideBgImage ? 'url("' + p.overrideBgImage + '")' : (p.overrideBgGradient || '');
          if (!resolvedBg) {
            for (const el of bgCandidates) {
              if (!el) continue;
              const bi = window.getComputedStyle(el).backgroundImage;
              if (bi && bi !== 'none' && bi.includes('url(')) {
                resolvedBg = bi;
                break;
              }
            }
          }
          if (resolvedBg) {
            img.style.opacity = '0';
            const inner = img.closest('.playerAvatarAutoSizeInner') || img.parentElement;
            if (inner) {
              inner.style.backgroundImage = resolvedBg;
              inner.style.backgroundSize = resolvedBg.includes('url(') ? '1920px auto' : 'cover';
              inner.style.backgroundPosition = resolvedBg.includes('url(') ? '-498px -36px' : 'center';
              inner.style.backgroundRepeat = 'no-repeat';
            }
          }
        }
      });
    }

    if (hasCustomFrame) {
      let frameEl = avatarWrap.querySelector('.profile_avatar_frame');
      if (p.avatarFrameOverrideUrl) {
        if (!frameEl) {
          frameEl = document.createElement('div');
          frameEl.className = 'profile_avatar_frame';
          avatarWrap.appendChild(frameEl);
        }
        frameEl.innerHTML = '<img src="' + p.avatarFrameOverrideUrl + '" style="width:100%;height:100%;object-fit:contain;transform:scale(1.22);" />';
      } else if (p.avatarFramePreset === 'none') {
        if (frameEl) frameEl.style.display = 'none';
      } else if (p.avatarFramePreset && p.avatarFramePreset !== 'original') {
        if (frameEl) frameEl.style.display = 'none';
        const presetStyles = {
          neon_cyan: 'border:3px solid #22d3ee;box-shadow:0 0 18px rgba(34,211,238,0.85), inset 0 0 12px rgba(34,211,238,0.45);',
          nebula_violet: 'border:3px solid #c084fc;box-shadow:0 0 22px rgba(192,132,252,0.85), 0 0 36px rgba(52,211,153,0.45);',
          crimson_gold: 'border:3px solid #f59e0b;box-shadow:0 0 18px rgba(245,158,11,0.85), 0 0 32px rgba(239,68,68,0.55);',
          minimal_white: 'border:2px solid rgba(255,255,255,0.82);box-shadow:0 0 14px rgba(255,255,255,0.35);',
        };
        const css = presetStyles[p.avatarFramePreset];
        if (css) {
          const ring = document.createElement('div');
          ring.className = 'sdiy-frame-preset';
          ring.setAttribute('style', css);
          avatarWrap.style.position = 'relative';
          avatarWrap.appendChild(ring);
        }
      }
    }
  }

  function applyCustomInfoBox(box) {
    const existingInjected = document.getElementById('sdiy-injected-infobox');
    if (!box || !box.enabled) {
      if (existingInjected) existingInjected.remove();
      return;
    }
    const leftCol = document.querySelector('.profile_leftcol');
    if (!leftCol) return;
    let card = existingInjected;
    if (!card) {
      card = document.createElement('div');
      card.id = 'sdiy-injected-infobox';
      card.className = 'profile_customization sdiy-infobox-card';
      card.setAttribute('data-sdiy-part', 'custom_info_box');
      leftCol.insertBefore(card, leftCol.firstChild);
    }
    const safeTitle = (box.title || '自定义信息框').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    card.innerHTML =
      '<div class="profile_customization_header">' + safeTitle + '</div>' +
      '<div class="profile_customization_block"><div class="showcase_content_bg sdiy-infobox-body">' +
      renderBbcodeToSteamHtml(box.body || '') +
      '</div></div>';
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
      Object.values(showcaseRegistry).forEach((entry) => {
        if (entry.contentEl && entry.origHTML !== null) entry.contentEl.innerHTML = entry.origHTML;
      });
      const sumEl = document.querySelector('.profile_summary');
      if (sumEl && origSummaryHTML !== null) sumEl.innerHTML = origSummaryHTML;
      const personaEl = document.querySelector('.actual_persona_name');
      if (personaEl && origPersonaName !== null) personaEl.textContent = origPersonaName;
      const pageEl = document.querySelector('.no_header.profile_page') || document.body;
      if (origBgStyle !== null) pageEl.setAttribute('style', origBgStyle);
      const vidWrap = document.querySelector('.profile_animated_background');
      if (vidWrap && origVideoDisplay !== null) vidWrap.style.display = origVideoDisplay;
      const avatarWrap = document.querySelector('.playerAvatar.profile_header_size');
      if (avatarWrap && origAvatarHTML !== null) avatarWrap.innerHTML = origAvatarHTML;
      const injected = document.getElementById('sdiy-injected-infobox');
      if (injected) injected.remove();
      applySteamTheme('original');
      return;
    }

    // 1. 主题与透明模式
    applySteamTheme(p.themeId || 'original');

    // 2. 背景覆盖 & 原始 1920 / 全屏铺满切换
    const pageEl = document.querySelector('.no_header.profile_page') || document.body;
    const vidWrap = document.querySelector('.profile_animated_background');
    if (origBgStyle === null) origBgStyle = pageEl.getAttribute('style') || '';
    if (vidWrap && origVideoDisplay === null) origVideoDisplay = vidWrap.style.display || '';

    const bgSizeCss = p.bgFitMode === 'fullscreen' ? 'cover' : '1920px auto';
    if (p.overrideBgImage) {
      if (vidWrap) vidWrap.style.display = 'none';
      pageEl.style.backgroundImage = 'url("' + p.overrideBgImage + '")';
      pageEl.style.backgroundSize = bgSizeCss;
      pageEl.style.backgroundPosition = 'center top';
      pageEl.style.backgroundRepeat = 'no-repeat';
    } else if (p.overrideBgGradient) {
      if (vidWrap) vidWrap.style.display = 'none';
      pageEl.style.backgroundImage = p.overrideBgGradient;
      pageEl.style.backgroundSize = 'cover';
      pageEl.style.backgroundRepeat = 'no-repeat';
    } else {
      pageEl.setAttribute('style', origBgStyle);
      if (p.bgFitMode === 'fullscreen') {
        pageEl.style.backgroundSize = 'cover';
      }
      if (vidWrap) vidWrap.style.display = origVideoDisplay;
    }

    // 3. 昵称与个人简介
    const personaEl = document.querySelector('.actual_persona_name');
    if (personaEl) {
      if (origPersonaName === null) origPersonaName = personaEl.textContent.trim();
      personaEl.textContent = p.overridePersonaName ? p.overridePersonaName : origPersonaName;
    }
    const sumEl = document.querySelector('.profile_summary');
    if (sumEl) {
      if (p.overrideSummary && p.summaryBbcode) {
        if (origSummaryHTML === null) origSummaryHTML = sumEl.innerHTML;
        sumEl.innerHTML = renderBbcodeToSteamHtml(p.summaryBbcode);
      } else if (origSummaryHTML !== null) {
        sumEl.innerHTML = origSummaryHTML;
      }
    }

    // 4. 头像与头像框试穿
    applyAvatarAndFrame(p);

    // 5. 自定义信息框展柜实时预览
    applyCustomInfoBox(p.customInfoBox);

    // 6. 多展柜独立覆盖渲染
    const overrides = p.showcaseOverrides || {};
    Object.keys(showcaseRegistry).forEach((partId) => {
      const entry = showcaseRegistry[partId];
      if (!entry || !entry.contentEl || entry.kind !== 'image_showcase') return;
      const ov = overrides[partId];
      const hasArt = ov && ((ov.composedPreviews && ov.composedPreviews.length > 0) || ov.fgPreviewUrl);
      if (!hasArt) {
        entry.contentEl.innerHTML = entry.origHTML;
      } else {
        entry.contentEl.innerHTML = renderShowcaseOverrideHtml(ov);
      }
    });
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
    """抓取真实 Steam 个人资料页完整 HTML，补全静态资源域名并注入全槽位元素侦测与实时编辑桥接脚本。"""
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
