from __future__ import annotations

import re

import httpx
from fastapi.responses import HTMLResponse

from .steam_importer import normalize_steam_url

# 注入到真实 Steam 个人资料镜像页的全槽位侦测 + 多展柜实时编辑引擎：
# 1. 精确识别 Steam 真实 DOM 类名（.screenshot_showcase_primary.single / .screenshot_showcase_rightcol /
#    .myworkshop_showcase / .myscreenshots / .favoriteguide_showcase / .customtext_showcase / .favoritegame_showcase）；
# 2. 为每个元素提取完整的 previewAssets（主图 + 侧条 + 5连/10连切片 + 徽章/成就图标网格 + 动态背景视频），
#    并在 window.load 后刷新真实图片宽高，彻底杜绝 0×0 尺寸显示；
# 3. 选中任意模块时自动平滑滚动到该模块居中并脉冲高亮；支持就地编辑页面原有的自定义信息框（如 Stuff / PC Stuff）。
MIRROR_BRIDGE_SCRIPT = r"""
<style id="sdiy-mirror-base">
  #global_header, .responsive_header, #footer, #footer_spacer, .profile_comment_area, .profile_awards_section {
    display: none !important;
  }
  html, body {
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
  body.sdiy-inspect-on [data-sdiy-part] {
    cursor: pointer !important;
    transition: outline-color 0.14s ease, box-shadow 0.14s ease;
  }
  body.sdiy-inspect-on [data-sdiy-part]:hover {
    outline: 2px dashed #38bdf8 !important;
    outline-offset: 2px !important;
    box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.16) !important;
  }
  [data-sdiy-selected="true"] {
    outline: 2px solid #818cf8 !important;
    outline-offset: 3px !important;
    box-shadow: 0 0 0 5px rgba(129, 140, 248, 0.30) !important;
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
  let inspectEnabled = true;

  const showcaseRegistry = {}; // partId -> { rootEl, contentEl, headerEl, origHTML, origHeader, defaultMode, kind }
  const originalAssetCache = {}; // partId -> { assetUrl, previewAssets, dimensions } 防止换图后 window.load 二次扫描冲掉原图预览
  let activePatchedShowcaseIds = new Set();
  let isAvatarPatched = false;
  let isBgPatched = false;

  function extractAppIdFromUrl(url) {
    if (!url) return null;
    const m = url.match(/\/(?:items|apps)\/(\d+)\//i);
    return m ? m[1] : null;
  }

  function inferImgDims(img) {
    if (!img) return { w: 0, h: 0 };
    let w = img.naturalWidth || Math.round(img.clientWidth) || 0;
    let h = img.naturalHeight || Math.round(img.clientHeight) || 0;
    const src = img.src || '';
    if (!w) {
      const mw = src.match(/[?&]imw=(\d+)/i);
      if (mw) w = parseInt(mw[1], 10);
    }
    if (!h) {
      const mh = src.match(/[?&]imh=(\d+)/i);
      if (mh) h = parseInt(mh[1], 10);
    }
    return { w, h };
  }

  function formatDims(w, h, fallback) {
    if (w > 0 && h > 0) return w + '×' + h + ' px';
    if (w > 0) return w + 'px 宽';
    return fallback || '';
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
        originLabel: kind === 'background' ? '点数商店 / 社区市场背景' : 'Steam 点数商店物品',
        appId,
        shopUrl: appId ? 'https://store.steampowered.com/points/shop/app/' + appId : 'https://store.steampowered.com/points/shop/',
      };
    }
    if (lower.includes('steamuserimages') || lower.includes('steamusercontent') || lower.includes('/ugc/') || lower.includes('/avatars/')) {
      return {
        originType: 'custom_diy',
        originLabel: '玩家自定义上传',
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

  let detectedParts = {};

  function detectShowcaseMeta(el, idx) {
    const headerEl = el.querySelector('.profile_customization_header');
    const header = (headerEl?.textContent || '').replace(/\s+/g, ' ').trim();
    const lowerHeader = header.toLowerCase();
    const cls = el.className || '';

    if (lowerHeader.includes('最新动态') || lowerHeader.includes('recent activity')) {
      return null;
    }

    // 1. 真实自定义信息框（无论标题是什么，只要有 .customtext_showcase / .showcase_notes 就是自定义信息框！）
    const customTextBox = el.querySelector('.customtext_showcase');
    if (customTextBox || lowerHeader.includes('自定义信息框') || lowerHeader.includes('custom info box')) {
      const notesEl = el.querySelector('.showcase_notes') || el.querySelector('.showcase_content_bg') || el;
      return {
        kind: 'info_box',
        showcaseType: 'custom_info_box',
        itemCount: 1,
        defaultMode: 'custom_info_box',
        title: (header || '自定义信息框') + ' #' + (idx + 1),
        rawHeader: header || '自定义信息框',
        originType: 'custom_diy',
        originLabel: '自定义信息框 (BBCode)',
        editable: true,
        contentEl: notesEl,
        headerEl,
        assetUrl: '',
        previewAssets: [],
        textPreview: (notesEl.innerText || '').trim().slice(0, 600),
        dimensions: '最高 ~8,000 字 BBCode',
        hint: '直接编辑标题与正文，实时替换此信息框预览。',
      };
    }

    // 2. 指南展柜（必须在创意工坊之前判断，因为 Steam 指南内页也复用了 .workshop_showcase_item_image 类名！）
    if (
      el.querySelector('.favoriteguide_showcase, .myguide_showcase') ||
      lowerHeader.includes('指南') ||
      lowerHeader.includes('guide')
    ) {
      const contentEl = el.querySelector('.favoriteguide_showcase, .myguide_showcase') || el.querySelector('.showcase_content_bg') || el;
      const imgs = Array.from(contentEl.querySelectorAll('.workshop_showcase_item_image, .guide_showcase_item_image')).filter((i) => i.src);
      const previewAssets = imgs.slice(0, 8).map((im, k) => {
        const d = inferImgDims(im);
        return { url: im.src, width: d.w, height: d.h, role: 'guide', label: '指南 #' + (k + 1) };
      });
      const first = imgs[0];
      const d0 = inferImgDims(first);
      return {
        kind: 'image_showcase',
        showcaseType: 'guide',
        itemCount: imgs.length || 1,
        defaultMode: 'guide_4',
        title: (header || '指南展柜') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: '自定义指南封面',
        editable: true,
        contentEl,
        headerEl,
        assetUrl: first ? first.src : '',
        previewAssets,
        dimensions: formatDims(d0.w, d0.h, '4×150px · ≤2MiB'),
        hint: '支持 4×150px 拼接封面（单张 ≤ 2 MiB），通过 /sharedfiles/editguide/?appid=753 创建。',
      };
    }

    // 3. 创意工坊展柜（.myworkshop_showcase，排除顶部小头像）
    if (el.querySelector('.myworkshop_showcase') || lowerHeader.includes('创意工坊') || lowerHeader.includes('workshop')) {
      const contentEl = el.querySelector('.myworkshop_showcase') || el.querySelector('.showcase_content_bg') || el;
      const imgs = Array.from(el.querySelectorAll('.workshop_showcase_item_image')).filter((i) => i.src);
      const previewAssets = imgs.slice(0, 15).map((im, k) => {
        const d = inferImgDims(im);
        return { url: im.src, width: d.w, height: d.h, role: 'workshop', label: '#' + (k + 1) };
      });
      const first = imgs[0];
      const d0 = inferImgDims(first);
      return {
        kind: 'image_showcase',
        showcaseType: 'workshop',
        itemCount: imgs.length || 5,
        defaultMode: 'workshop_5',
        title: (header || '创意工坊展柜') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: `创意工坊 ${imgs.length || 5} 格拼接`,
        editable: true,
        contentEl,
        headerEl,
        assetUrl: first ? first.src : '',
        previewAssets,
        dimensions: `${imgs.length || 5} 格 · 每片 ${formatDims(d0.w, d0.h, '150px')}`,
        hint: '5 列拼接展柜（每片 150px、缝 4px，总画布 766px），支持整图自动 5 等分替换预览。',
      };
    }

    // 4. 艺术作品展柜（区分单图精选 .single vs 双联 .screenshot_showcase_rightcol）
    if (cls.includes('myart') || lowerHeader.includes('艺术作品') || lowerHeader.includes('artwork')) {
      const contentEl = el.querySelector('.screenshot_showcase') || el.querySelector('.showcase_content_bg') || el;
      const primaryImg = el.querySelector('.screenshot_showcase_primary img:not(.screenshot_showcase_staticon)');
      const sideImgs = Array.from(
        el.querySelectorAll('.screenshot_showcase_rightcol .screenshot_showcase_smallscreenshot img:not(.screenshot_showcase_staticon)')
      ).filter((i) => i.src);
      const isSingle = Boolean(el.querySelector('.screenshot_showcase_primary.single')) || (lowerHeader.includes('精选') || lowerHeader.includes('featured'));
      const isDual = !isSingle && (sideImgs.length > 0 || Boolean(el.querySelector('.screenshot_showcase_rightcol')));

      const previewAssets = [];
      if (primaryImg && primaryImg.src) {
        const dp = inferImgDims(primaryImg);
        previewAssets.push({ url: primaryImg.src, width: dp.w, height: dp.h, role: 'primary', label: isDual ? '主图 506px' : '精选 630px' });
      }
      sideImgs.slice(0, 3).forEach((im, k) => {
        const ds = inferImgDims(im);
        previewAssets.push({ url: im.src, width: ds.w, height: ds.h, role: 'side', label: sideImgs.length === 1 ? '侧条 100px' : '侧格 #' + (k + 1) });
      });

      const dp = inferImgDims(primaryImg);
      return {
        kind: 'image_showcase',
        showcaseType: isDual ? 'artwork' : 'featured_art',
        itemCount: isDual ? (1 + sideImgs.length) : 1,
        defaultMode: isDual ? 'artwork_dual' : 'featured',
        title: (header || (isDual ? '艺术作品展柜' : '精选艺术作品展柜')) + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: isDual ? '双联艺术作品 (506+100)' : '精选单图 (630px)',
        editable: true,
        contentEl,
        headerEl,
        assetUrl: primaryImg ? primaryImg.src : '',
        previewAssets,
        dimensions: isDual
          ? `主 ${formatDims(dp.w, dp.h, '506px')} + 侧 ${sideImgs.length || 1} 格`
          : formatDims(dp.w, dp.h, '630px'),
        hint: isDual
          ? '主图 506px + 间隙 9px + 右侧长条 100px，上传整图即可自动无缝双联切图。'
          : '精选单图 630px 宽长展柜（≤ 5 MiB），支持静图 PNG 与呼吸微动效 GIF。',
      };
    }

    // 5. 截图展柜（.myscreenshots）
    if (cls.includes('myscreenshots') || lowerHeader.includes('截图') || lowerHeader.includes('screenshot')) {
      const contentEl = el.querySelector('.screenshot_showcase') || el.querySelector('.showcase_content_bg') || el;
      const primaryImg = el.querySelector('.screenshot_showcase_primary img:not(.screenshot_showcase_staticon)');
      const sideImgs = Array.from(
        el.querySelectorAll('.screenshot_showcase_rightcol .screenshot_showcase_smallscreenshot img:not(.screenshot_showcase_staticon)')
      ).filter((i) => i.src);
      const previewAssets = [];
      if (primaryImg && primaryImg.src) {
        const dp = inferImgDims(primaryImg);
        previewAssets.push({ url: primaryImg.src, width: dp.w, height: dp.h, role: 'primary', label: '主截图 506px' });
      }
      sideImgs.slice(0, 3).forEach((im, k) => {
        const ds = inferImgDims(im);
        previewAssets.push({ url: im.src, width: ds.w, height: ds.h, role: 'side', label: '侧截图 #' + (k + 1) });
      });
      const dp = inferImgDims(primaryImg);
      return {
        kind: 'image_showcase',
        showcaseType: 'screenshot',
        itemCount: 1 + sideImgs.length,
        defaultMode: 'screenshot_4',
        title: (header || '截图展柜') + ' #' + (idx + 1),
        originType: 'custom_diy',
        originLabel: '截图 4 连展柜',
        editable: true,
        contentEl,
        headerEl,
        assetUrl: primaryImg ? primaryImg.src : '',
        previewAssets,
        dimensions: `主 ${formatDims(dp.w, dp.h, '506px')} + ${sideImgs.length} 侧格`,
        hint: '506px 主截图 + 右侧 3 张 100px 侧格，上传整图可自动 4 分块切片。',
      };
    }

    // 6. 成就展柜（采集全部成就图标网格 + 所属游戏 AppID）
    if (lowerHeader.includes('成就') || lowerHeader.includes('achievement')) {
      const imgs = Array.from(el.querySelectorAll('.achievement_showcase img, .showcase_achievement img, .showcase_content_bg img')).filter((i) => i.src);
      const previewAssets = imgs.slice(0, 21).map((im) => ({
        url: im.src,
        width: 64,
        height: 64,
        role: 'icon',
        label: im.getAttribute('title') || im.getAttribute('alt') || '',
      }));
      const firstImg = imgs[0];
      const appId = firstImg ? extractAppIdFromUrl(firstImg.src) : null;
      return {
        kind: 'steam_showcase',
        showcaseType: lowerHeader.includes('稀有') || lowerHeader.includes('rarest') ? 'rarest_achievement' : 'achievement',
        itemCount: imgs.length,
        defaultMode: null,
        title: (header || '成就展柜') + ' #' + (idx + 1),
        originType: 'steam_shop',
        originLabel: `成就展示 (${imgs.length} 枚)`,
        appId,
        shopUrl: appId ? 'https://store.steampowered.com/app/' + appId + '/' : null,
        editable: false,
        contentEl: el,
        headerEl,
        assetUrl: firstImg ? firstImg.src : '',
        previewAssets,
        hint: '常用于字母/图标成就拼字（如 Zup! 系列）；点数商店最高可升至 3 级展示 21 枚。',
      };
    }

    // 7. 徽章收藏家（采集全部徽章图标网格）
    if (lowerHeader.includes('徽章') || lowerHeader.includes('badge')) {
      const imgs = Array.from(el.querySelectorAll('img.badge_icon, .showcase_badge img')).filter((i) => i.src);
      const previewAssets = imgs.slice(0, 18).map((im) => ({
        url: im.src,
        width: 80,
        height: 80,
        role: 'icon',
        label: im.getAttribute('title') || im.getAttribute('alt') || '',
      }));
      const firstImg = imgs[0];
      const appId = firstImg ? extractAppIdFromUrl(firstImg.src) : null;
      return {
        kind: 'steam_showcase',
        showcaseType: 'badge_collector',
        itemCount: imgs.length,
        defaultMode: null,
        title: (header || '徽章收藏家') + ' #' + (idx + 1),
        originType: 'steam_shop',
        originLabel: `徽章展示 (${imgs.length} 枚)`,
        appId,
        marketUrl: appId ? 'https://steamcommunity.com/my/gamecards/' + appId + '/' : 'https://steamcommunity.com/my/badges/',
        shopUrl: appId ? 'https://www.steamcardexchange.net/index.php?gamepage-appid-' + appId : null,
        editable: false,
        contentEl: el,
        headerEl,
        assetUrl: firstImg ? firstImg.src : '',
        previewAssets,
        hint: '挑选同色系游戏徽章统一整体视觉色调，可直达对应卡牌页批量合成。',
      };
    }

    // 8. 最喜爱的游戏（极简主页高频用来放单横幅游戏卡，如 Apr48 的 Narcissu）
    if (el.querySelector('.favoritegame_showcase') || lowerHeader.includes('最喜爱的游戏') || lowerHeader.includes('favorite game')) {
      const capImg = el.querySelector('.game_capsule, .favoritegame_showcase img');
      const link = el.querySelector('a[href*="/app/"]');
      const mApp = link ? (link.getAttribute('href') || '').match(/\/app\/(\d+)/) : null;
      const appId = (mApp && mApp[1]) || (capImg ? extractAppIdFromUrl(capImg.src) : null);
      const gameTitle = (el.querySelector('.showcase_item_detail_title')?.textContent || '').trim();
      return {
        kind: 'steam_showcase',
        showcaseType: 'favorite_game',
        itemCount: 1,
        defaultMode: null,
        title: (header || '最喜爱的游戏') + ' #' + (idx + 1),
        assetName: gameTitle || undefined,
        originType: 'steam_shop',
        originLabel: 'Steam 游戏横幅展柜',
        appId,
        shopUrl: appId ? 'https://store.steampowered.com/app/' + appId + '/' : null,
        editable: false,
        contentEl: el,
        headerEl,
        assetUrl: capImg ? capImg.src : '',
        previewAssets: capImg && capImg.src ? [{ url: capImg.src, width: 184, height: 69, role: 'primary', label: gameTitle || '游戏封面' }] : [],
        hint: '极简暗黑/留白风主页常放 1 个高颜值游戏横幅在顶部做视觉呼应。',
      };
    }

    return null;
  }

  function scanAndTagParts() {
    detectedParts = {};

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
        originLabel: '点数商店头像框',
        appId: cls.appId,
        shopUrl: cls.shopUrl || 'https://store.steampowered.com/points/shop/c/avatar',
        assetUrl: frameImg.src,
        previewAssets: [{ url: frameImg.src, width: 224, height: 224, role: 'frame', label: '当前边框' }],
        editable: true,
        hint: '可在下方试穿光环或上传透明 PNG 边框，满意后再去点数商店购买。',
      };
    } else {
      detectedParts.avatar_frame = {
        id: 'avatar_frame',
        title: '头像框 (Avatar Frame)',
        originType: 'default',
        originLabel: '未佩戴 / 可试穿',
        appId: null,
        shopUrl: 'https://store.steampowered.com/points/shop/c/avatar',
        assetUrl: '',
        previewAssets: [],
        editable: true,
        hint: '支持光环试穿或上传 224×224 透明边框 PNG 实时预览。',
      };
    }

    // 2. 个人头像
    if (isAvatarPatched && originalAssetCache.avatar) {
      detectedParts.avatar = originalAssetCache.avatar;
    } else {
      const avatarWrap = document.querySelector('.playerAvatar.profile_header_size');
      const avatarImgs = avatarWrap ? Array.from(avatarWrap.querySelectorAll('img')).filter((i) => !i.closest('.profile_avatar_frame')) : [];
      const avatarImg = avatarImgs[avatarImgs.length - 1];
      if (avatarWrap && avatarImg && !avatarImg.src.startsWith('blob:')) {
        avatarWrap.setAttribute('data-sdiy-part', 'avatar');
        if (origAvatarHTML === null) origAvatarHTML = avatarWrap.innerHTML;
        const cls = classifyAssetUrl(avatarImg.src, 'avatar');
        detectedParts.avatar = {
          id: 'avatar',
          title: '个人头像 (Avatar · 184×184)',
          originType: cls.originType === 'steam_shop' ? 'steam_shop' : 'custom_diy',
          originLabel: cls.originType === 'steam_shop' ? '点数商店动态头像' : '自定义上传头像',
          appId: cls.appId,
          shopUrl: cls.shopUrl,
          assetUrl: avatarImg.src,
          previewAssets: [{ url: avatarImg.src, width: 184, height: 184, role: 'avatar', label: '原头像' }],
          dimensions: '184×184 px',
          editable: true,
          hint: '支持上传 184×184 自定义头像，或一键生成与 1920 背景无缝对齐的联动头像。',
        };
        originalAssetCache.avatar = detectedParts.avatar;
      }
    }

    // 3. 昵称与个人简介
    const summaryEl = document.querySelector('.profile_summary');
    const personaEl = document.querySelector('.actual_persona_name');
    if (personaEl && origPersonaName === null) origPersonaName = personaEl.textContent.trim();
    if (summaryEl) {
      summaryEl.setAttribute('data-sdiy-part', 'summary');
      detectedParts.summary = {
        id: 'summary',
        title: '昵称与个人简介 (Summary)',
        originType: 'custom_diy',
        originLabel: '自定义文本 / BBCode',
        appId: null,
        shopUrl: null,
        assetUrl: '',
        previewAssets: [],
        editable: true,
        textPreview: (summaryEl.innerText || '').trim(),
        extraMeta: origPersonaName || '',
        hint: '支持实时试改昵称与 BBCode 个人简介（[h1] 蓝字、[spoiler] 黑幕等）。',
      };
    }

    // 4. 扫描全部展柜
    const allShowcases = Array.from(document.querySelectorAll('.profile_leftcol .profile_customization'));
    let imageShowcaseCount = 0;
    let hasRealInfoBox = false;
    allShowcases.forEach((scRoot, idx) => {
      const partId = 'showcase_' + idx;
      // 若该展柜当前正处于 DIY 覆写状态，保留原始缓存信息，绝不用临时替换 DOM 覆盖原图数据
      if (activePatchedShowcaseIds.has(partId) && originalAssetCache[partId]) {
        const cached = originalAssetCache[partId];
        detectedParts[partId] = cached;
        if (cached.showcaseKind === 'image_showcase') imageShowcaseCount++;
        if (cached.showcaseKind === 'info_box') hasRealInfoBox = true;
        return;
      }
      const meta = detectShowcaseMeta(scRoot, idx);
      if (!meta) return;
      scRoot.setAttribute('data-sdiy-part', partId);
      if (!showcaseRegistry[partId]) {
        showcaseRegistry[partId] = {
          rootEl: scRoot,
          contentEl: meta.contentEl,
          headerEl: meta.headerEl,
          origHTML: meta.contentEl ? meta.contentEl.innerHTML : scRoot.innerHTML,
          origHeader: meta.rawHeader || '',
          defaultMode: meta.defaultMode,
          kind: meta.kind,
        };
      }
      if (meta.kind === 'image_showcase') imageShowcaseCount++;
      if (meta.kind === 'info_box') hasRealInfoBox = true;
      const prevCache = originalAssetCache[partId];
      const finalAssetUrl =
        meta.assetUrl && !meta.assetUrl.startsWith('blob:') ? meta.assetUrl : (prevCache?.assetUrl || '');
      const validPreviewAssets = (meta.previewAssets || []).filter((a) => a.url && !a.url.startsWith('blob:'));
      const finalPreviewAssets = validPreviewAssets.length > 0 ? validPreviewAssets : (prevCache?.previewAssets || []);
      const partObj = {
        id: partId,
        title: meta.title,
        showcaseKind: meta.kind,
        showcaseType: meta.showcaseType || null,
        itemCount: meta.itemCount || 0,
        defaultShowcaseMode: meta.defaultMode,
        assetName: meta.assetName,
        originType: meta.originType,
        originLabel: meta.originLabel,
        appId: meta.appId || null,
        marketUrl: meta.marketUrl || null,
        shopUrl: meta.shopUrl || null,
        assetUrl: finalAssetUrl,
        previewAssets: finalPreviewAssets,
        dimensions: meta.dimensions || prevCache?.dimensions || undefined,
        textPreview: meta.textPreview || undefined,
        editable: meta.editable,
        hint: meta.hint,
      };
      detectedParts[partId] = partObj;
      if (finalAssetUrl || finalPreviewAssets.length > 0 || !prevCache) {
        originalAssetCache[partId] = partObj;
      }
    });

    if (imageShowcaseCount === 0) {
      detectedParts.showcase_virtual = {
        id: 'showcase_virtual',
        title: '新增预览展柜 (10 级解锁)',
        showcaseKind: 'image_showcase',
        defaultShowcaseMode: 'featured',
        originType: 'custom_diy',
        originLabel: '自定义 DIY 展柜',
        editable: true,
        previewAssets: [],
        dimensions: '支持 5 种展柜切图',
        hint: '当前主页未装配图片展柜，可直接上传立绘预览 5 种展柜效果。',
      };
    }

    // 若原主页没有自定义信息框，提供一个快捷插入入口
    if (!hasRealInfoBox) {
      detectedParts.custom_info_box = {
        id: 'custom_info_box',
        title: '自定义信息框 (新增预览)',
        showcaseKind: 'info_box',
        originType: 'custom_diy',
        originLabel: '长文本 / 名片展柜',
        editable: true,
        previewAssets: [],
        dimensions: '最高 ~8,000 字 BBCode',
        hint: '开启后在展柜区顶部实时插入信息框预览，支持套用个人名片与主机配置模板。',
      };
    }

    // 5. 头部展示徽章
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
        originLabel: '卡牌合成徽章',
        appId: badgeAppId,
        marketUrl: badgeAppId ? 'https://steamcommunity.com/my/gamecards/' + badgeAppId + '/' : 'https://steamcommunity.com/my/badges/',
        shopUrl: badgeAppId ? 'https://www.steamcardexchange.net/index.php?gamepage-appid-' + badgeAppId : null,
        assetUrl: bImg ? bImg.src : '',
        previewAssets: bImg && bImg.src ? [{ url: bImg.src, width: 80, height: 80, role: 'icon', label: badgeRealName || '展示徽章' }] : [],
        textPreview: badgeRealName,
        editable: false,
        hint: '前往游戏徽章页可一键批量补齐剩余卡牌合成同款徽章。',
      };
    }

    // 6. 背景
    const pageEl = document.querySelector('.no_header.profile_page') || document.body;
    pageEl.setAttribute('data-sdiy-part', 'background');
    if (isBgPatched && originalAssetCache.background) {
      detectedParts.background = originalAssetCache.background;
    } else {
      const vidSource = document.querySelector('.profile_animated_background video source, .profile_animated_background video');
      const styleBg = window.getComputedStyle(pageEl).backgroundImage || '';
      const bgMatch = styleBg.match(/url\(["']?([^"')]+)["']?\)/);
      const rawBgUrl = (vidSource && (vidSource.src || vidSource.getAttribute('src'))) || (bgMatch ? bgMatch[1] : '');
      const bgAssetUrl = rawBgUrl && !rawBgUrl.startsWith('blob:') ? rawBgUrl : (originalAssetCache.background?.assetUrl || '');
      const bgCls = classifyAssetUrl(bgAssetUrl, 'background');
      detectedParts.background = {
        id: 'background',
        title: vidSource ? '动态资料背景 (Animated BG)' : '个人资料背景 (Background)',
        assetName: vidSource ? '动态视频背景 (WebM/MP4)' : '静态资料背景',
        originType: bgAssetUrl ? 'steam_shop' : 'default',
        originLabel: bgAssetUrl ? '点数商店 / 市场背景' : '默认深色背景',
        appId: bgCls.appId,
        marketUrl: bgCls.appId
          ? 'https://steamcommunity.com/market/search?appid=753&category_753_Game%5B%5D=tag_app_' + bgCls.appId + '&category_753_item_class%5B%5D=tag_item_class_3'
          : null,
        shopUrl: bgCls.shopUrl || 'https://store.steampowered.com/points/shop/c/backgrounds',
        assetUrl: bgAssetUrl,
        previewAssets: bgAssetUrl
          ? [{ url: bgAssetUrl, width: 1920, height: 1080, role: vidSource ? 'video' : 'background', label: vidSource ? '动态背景' : '背景原图' }]
          : [],
        editable: true,
        hint: '支持上传 1920×1080 背景试看，并在「原始 1920 居中（融图推荐）」与「全屏铺满」间切换。',
      };
      if (bgAssetUrl) originalAssetCache.background = detectedParts.background;
    }

    const isTransparent =
      document.body.className.includes('GameProfile') ||
      window.getComputedStyle(document.body).getPropertyValue('--gradient-background').includes('rgba(255, 255, 255, 0)');
    const themeAppMatch = document.body.className.match(/GameProfile_(\d+)_/);
    const themeAppId = themeAppMatch ? themeAppMatch[1] : (isTransparent ? '534380' : null);

    // 7. 配色主题与透明皮肤
    detectedParts.theme = {
      id: 'theme',
      title: isTransparent ? '特殊透明主题 (Special Profile)' : '配色主题与透明皮肤 (Theme)',
      assetName: isTransparent ? 'Special Profile 透明主题' : (origBodyClass.match(/\b(\w+Theme)\b/)?.[1] || '默认主题'),
      originType: isTransparent ? 'steam_shop' : 'default',
      originLabel: '6 套官方主题 + 透明试穿',
      appId: themeAppId,
      marketUrl: null,
      shopUrl: themeAppId
        ? 'https://store.steampowered.com/points/shop/app/' + themeAppId
        : 'https://store.steampowered.com/points/shop/c/profilebundles',
      assetUrl: '',
      previewAssets: [],
      editable: true,
      hint: '一键试穿 Steam 官方 6 套免费主题或 Dying Light 2 透明毛玻璃骨架。',
    };

    window.parent.postMessage({ type: 'SDIY_PARTS_DETECTED', parts: Object.values(detectedParts) }, '*');
  }

  function highlightSelected(partId, shouldScroll) {
    document.querySelectorAll('[data-sdiy-selected="true"]').forEach((el) => el.removeAttribute('data-sdiy-selected'));
    if (!partId) return;
    const target = document.querySelector('[data-sdiy-part="' + partId + '"]');
    if (target) {
      target.setAttribute('data-sdiy-selected', 'true');
      if (shouldScroll && partId !== 'background' && partId !== 'theme') {
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (_e) {}
      }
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
    const tag = info.originType === 'steam_shop' ? '🛒 商店' : info.originType === 'custom_diy' ? '🎨 DIY' : '⚙ 切换';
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
    highlightSelected(pid, false);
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

    avatarWrap.innerHTML = origAvatarHTML;

    if (hasCustomAv) {
      const targetSrc = p.avatarOverrideUrl || '';
      const avScale = Number(p.avatarScale || 1);
      const avOx = Number(p.avatarOffsetX || 0);
      const avOy = Number(p.avatarOffsetY || 0);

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
    // 若用户选中的是页面上原有的某个自定义信息框，则就地替换，不额外重复插入
    const targetId = box && box.targetPartId;
    Object.entries(showcaseRegistry).forEach(([pid, entry]) => {
      if (entry.kind !== 'info_box') return;
      if (box && box.enabled && targetId === pid) {
        if (entry.headerEl && box.title) entry.headerEl.textContent = box.title;
        if (entry.contentEl) entry.contentEl.innerHTML = renderBbcodeToSteamHtml(box.body || '');
      } else {
        if (entry.headerEl && entry.origHeader) entry.headerEl.textContent = entry.origHeader;
        if (entry.contentEl && entry.origHTML !== null) entry.contentEl.innerHTML = entry.origHTML;
      }
    });

    if (!box || !box.enabled || (targetId && showcaseRegistry[targetId]?.kind === 'info_box')) {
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
      highlightSelected(msg.partId, Boolean(msg.scroll));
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
        if (entry.headerEl && entry.origHeader) entry.headerEl.textContent = entry.origHeader;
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

    applySteamTheme(p.themeId || 'original');

    const pageEl = document.querySelector('.no_header.profile_page') || document.body;
    const vidWrap = document.querySelector('.profile_animated_background');
    if (origBgStyle === null) origBgStyle = pageEl.getAttribute('style') || '';
    if (vidWrap && origVideoDisplay === null) origVideoDisplay = vidWrap.style.display || '';

    const bgSizeCss = p.bgFitMode === 'fullscreen' ? 'cover' : '1920px auto';
    isBgPatched = Boolean(p.overrideBgImage || p.overrideBgGradient);
    isAvatarPatched = Boolean(p.avatarOverrideUrl || p.avatarMatchBg);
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

    applyAvatarAndFrame(p);
    applyCustomInfoBox(p.customInfoBox);

    const overrides = p.showcaseOverrides || {};
    const nextPatched = new Set();
    let anyRevertedMissingAssets = false;
    Object.keys(showcaseRegistry).forEach((partId) => {
      const entry = showcaseRegistry[partId];
      if (!entry || !entry.contentEl || entry.kind !== 'image_showcase') return;
      const ov = overrides[partId];
      const hasArt = ov && ((ov.composedPreviews && ov.composedPreviews.length > 0) || ov.fgPreviewUrl);
      if (!hasArt) {
        const wasPatched = activePatchedShowcaseIds.has(partId);
        entry.contentEl.innerHTML = entry.origHTML;
        if (wasPatched) {
          const curPart = detectedParts[partId];
          if (!curPart || (!curPart.assetUrl && (!curPart.previewAssets || curPart.previewAssets.length === 0))) {
            anyRevertedMissingAssets = true;
          }
        }
      } else {
        nextPatched.add(partId);
        entry.contentEl.innerHTML = renderShowcaseOverrideHtml(ov);
      }
    });
    activePatchedShowcaseIds = nextPatched;
    if (anyRevertedMissingAssets) {
      setTimeout(scanAndTagParts, 50);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAndTagParts);
  } else {
    scanAndTagParts();
  }
  // 图片加载完毕后再刷新一次真实像素宽高，避免出现 0×0 / 506×0
  window.addEventListener('load', function () {
    setTimeout(scanAndTagParts, 350);
  });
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
