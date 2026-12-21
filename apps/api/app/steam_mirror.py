from __future__ import annotations

import html
import re
from typing import Any

import httpx
from fastapi.responses import HTMLResponse

from .steam_importer import normalize_steam_url

# 注入到真实 Steam 个人资料镜像页的轻量编辑桥接脚本：
# 1. 屏蔽外链跳转，确保用户点击页面不会跳离工作台；
# 2. 隐藏顶部全局 Steam 导航与底部 footer，只保留纯粹个人资料；
# 3. 监听父窗口 postMessage，实时将用户正在编辑的立绘/融图/双联展柜/背景/透明主题/简介应用到真实 Steam DOM 上！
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
</style>
<script>
(function () {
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
    if (!msg || msg.type !== 'SDIY_LIVE_PATCH') return;
    const p = msg.payload || {};

    // 0. 对比原主页模式：还原所有 DOM
    if (p.showOriginal) {
      if (origShowcaseEl && origShowcaseHTML !== null) {
        origShowcaseEl.innerHTML = origShowcaseHTML;
      }
      const sumEl = document.querySelector('.profile_summary');
      if (sumEl && origSummaryHTML !== null) {
        sumEl.innerHTML = origSummaryHTML;
      }
      const pageEl = document.querySelector('.no_header.profile_page') || document.body;
      if (origBgStyle !== null) {
        pageEl.setAttribute('style', origBgStyle);
      }
      document.body.className = origBodyClass;
      return;
    }

    // 1. 实时同步背景覆盖（仅当用户显式上传自定义背景或切换了创意工坊主题时）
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

    // 2. 实时同步简介（仅当用户在编辑器里修改过简介时）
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

    // 3. 实时同步展柜（当用户上传了立绘或生成了融图结果时，无缝替换真实展柜内容）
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

  // 通知父窗口镜像页已加载完毕
  window.parent.postMessage({ type: 'SDIY_MIRROR_READY' }, '*');
})();
</script>
"""


async def fetch_steam_profile_mirror_html(raw_query: str) -> HTMLResponse:
    """抓取真实 Steam 个人资料页完整 HTML，补全静态资源域名并注入实时编辑桥接脚本。"""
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

    # 剥离可能触发跳出或报错的第三方统计脚本，保留 Valve 官方样式与动画背景
    page_html = re.sub(r"<script[^>]*>.*?</script>", "", page_html, flags=re.S | re.I)

    # 注入 <base href="https://steamcommunity.com/"> 确保相对路径 CSS/图片全部正常加载
    if "<head>" in page_html.lower():
        page_html = re.sub(
            r"(<head[^>]*>)",
            r'\1<base href="https://steamcommunity.com/" target="_self">',
            page_html,
            count=1,
            flags=re.I,
        )
    else:
        page_html = '<base href="https://steamcommunity.com/" target="_self">' + page_html

    if "</body>" in page_html.lower():
        page_html = re.sub(r"(</body>)", MIRROR_BRIDGE_SCRIPT + r"\1", page_html, count=1, flags=re.I)
    else:
        page_html += MIRROR_BRIDGE_SCRIPT

    return HTMLResponse(
        content=page_html,
        headers={
            "Cache-Control": "no-store",
            "X-Frame-Options": "SAMEORIGIN",
        },
    )
