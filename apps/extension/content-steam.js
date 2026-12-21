// 注入到 steamcommunity.com 的合规助手脚本
// 原则：零密码接触、零 Cookie 读取、仅在用户当前官方页面辅助填表与采集展示层快照

(function () {
  const path = window.location.pathname;

  /** 1. 采集当前真实 Steam 主页快照（支持私密资料 & 真实动态背景） */
  function scrapeCurrentProfile() {
    const nameEl = document.querySelector('.actual_persona_name');
    const levelEl = document.querySelector('.friendPlayerLevelNum');
    const avatarEl = document.querySelector('.playerAvatarAutoSizeInner > img:last-of-type, .playerAvatar img');
    const frameEl = document.querySelector('.profile_avatar_frame img');
    const summaryEl = document.querySelector('.profile_summary');
    const videoEl = document.querySelector('.profile_animated_background video source, .profile_animated_background video');
    const bgContainer = document.querySelector('.no_header.profile_page, .profile_background_image_content');

    let bgUrl = '';
    if (bgContainer) {
      const styleBg = window.getComputedStyle(bgContainer).backgroundImage || '';
      const m = styleBg.match(/url\(["']?([^"')]+)["']?\)/);
      if (m) bgUrl = m[1];
    }

    const bodyClasses = document.body.className || '';
    const isTransparent =
      bodyClasses.includes('GameProfile') ||
      window.getComputedStyle(document.body).getPropertyValue('--gradient-background').includes('rgba(255, 255, 255, 0)');

    const idMatch = path.match(/\/profiles\/(\d{17})/);

    return {
      steam_id: idMatch ? idMatch[1] : 'current_user',
      persona_name: nameEl ? nameEl.textContent.trim() : 'Steam Player',
      avatar_url: avatarEl ? avatarEl.src : '',
      avatar_frame_url: frameEl ? frameEl.src : '',
      level: levelEl ? parseInt(levelEl.textContent.trim(), 10) || 10 : 10,
      summary_raw: summaryEl ? summaryEl.textContent.trim() : '',
      background_url: bgUrl,
      background_video_url: videoEl ? videoEl.src || videoEl.getAttribute('src') || '' : '',
      is_transparent_theme: isTransparent,
      theme_name: isTransparent ? 'GameProfile_Transparent' : 'DefaultTheme',
      source: 'extension_dom',
    };
  }

  // 响应弹窗的采集指令
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'SCRAPE_STEAM_PROFILE') {
      const snapshot = scrapeCurrentProfile();
      chrome.runtime.sendMessage({ type: 'SAVE_STEAM_SNAPSHOT', snapshot });
      sendResponse({ ok: true, snapshot });
    }
  });

  /** 2. 在官方艺术作品上传页 (/sharedfiles/edititem/767/3/) 挂载长图上传助手 */
  if (path.includes('/sharedfiles/edititem/767/3')) {
    chrome.storage.local.get(['activeSyncJob'], ({ activeSyncJob }) => {
      const panel = document.createElement('div');
      panel.style.cssText =
        'position:fixed;right:20px;bottom:20px;z-index:99999;width:320px;background:#121722;color:#e2e8f0;border:1px solid rgba(217,70,239,0.5);border-radius:12px;padding:14px;font-family:system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.55);font-size:12px;';

      const jobHint = activeSyncJob?.job
        ? `当前任务：<b>${activeSyncJob.job.job_id}</b>（已自动下载到 Downloads/SteamProfileDIY）`
        : '随时可用：选择导出文件后点击下方按钮注入长图参数。';

      panel.innerHTML = `
        <div style="font-weight:600;font-size:13px;color:#f0abfc;margin-bottom:6px;">Steam AI 主题 DIY · 长图上传助手</div>
        <div style="color:#94a3b8;line-height:1.5;margin-bottom:10px;">${jobHint}</div>
        <label style="display:flex;align-items:center;gap:6px;margin-bottom:8px;cursor:pointer;">
          <input id="sdiy-hex21" type="checkbox" />
          <span>选择 GIF 时自动修补尾字节 0x3B → 0x21</span>
        </label>
        <div style="display:flex;gap:8px;">
          <button id="sdiy-apply-long" style="flex:1;padding:7px 10px;border:none;border-radius:8px;background:#c026d3;color:#fff;font-weight:600;cursor:pointer;">注入长图参数 + 隐形标题</button>
        </div>
        <div id="sdiy-status" style="margin-top:8px;color:#34d399;font-size:11px;"></div>
      `;
      document.body.appendChild(panel);

      // 拦截 file input，按需对 GIF 做 0x3B -> 0x21 补丁
      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        fileInput.addEventListener('change', async () => {
          const hexToggle = document.getElementById('sdiy-hex21');
          if (!hexToggle || !hexToggle.checked) return;
          const file = fileInput.files && fileInput.files[0];
          if (!file || !file.name.toLowerCase().endsWith('.gif')) return;

          const buf = new Uint8Array(await file.arrayBuffer());
          if (buf.length > 6 && buf[buf.length - 1] === 0x3b) {
            buf[buf.length - 1] = 0x21;
            const patched = new File([buf], file.name, { type: file.type || 'image/gif' });
            const dt = new DataTransfer();
            dt.items.add(patched);
            fileInput.files = dt.files;
            const st = document.getElementById('sdiy-status');
            if (st) st.textContent = '已自动为 GIF 应用 0x21 尾字节兼容补丁！';
          }
        });
      }

      document.getElementById('sdiy-apply-long').addEventListener('click', () => {
        const wInput = document.getElementsByName('image_width')[0];
        const hInput = document.getElementsByName('image_height')[0];
        if (wInput && hInput) {
          wInput.value = '1000';
          wInput.removeAttribute('id');
          hInput.value = '1';
          hInput.removeAttribute('id');
        }
        const titleInput = document.querySelector('input[name="title"]');
        if (titleInput && !titleInput.value.trim()) {
          // U+E0021 社区常用隐形标题字符
          titleInput.value = '\u{E0021}';
        }
        const agreeBox = document.querySelector('input[name="agree_terms"]');
        if (agreeBox) agreeBox.checked = true;

        const st = document.getElementById('sdiy-status');
        if (st) {
          st.textContent = '已注入 image_width=1000 / image_height=1 并勾选声明，请确认文件后点击下方「保存并继续」。';
        }
      });
    });
  }

  /** 3. 上传完成跳转到 filedetails/?id=... 时自动回传作品 ID 到同步任务 */
  if (path.includes('/sharedfiles/filedetails')) {
    const idParam = new URLSearchParams(window.location.search).get('id');
    if (idParam) {
      chrome.runtime.sendMessage({
        type: 'REPORT_UPLOAD_RESULT',
        status: 'UPLOADED',
        itemId: idParam,
        message: `作品已发布（ID: ${idParam}），可前往展柜管理页装配。`,
      });
    }
  }

  /** 4. 在个人资料编辑页 (/edit/info) 提供简介 BBCode 一键填入与旧版回滚 */
  if (path.includes('/edit/info')) {
    chrome.storage.local.get(['activeSyncJob'], ({ activeSyncJob }) => {
      const bbcode = activeSyncJob?.job?.summary_bbcode;
      if (!bbcode) return;
      const summaryBox = document.querySelector('textarea[name="summary"]');
      if (!summaryBox) return;

      const oldSummary = summaryBox.value;
      const bar = document.createElement('div');
      bar.style.cssText =
        'margin:8px 0;padding:10px 12px;border-radius:8px;background:#1e1b4b;border:1px solid #818cf8;color:#e0e7ff;font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;';
      bar.innerHTML = `
        <span>检测到工作台生成的整活简介（${bbcode.length} 字）</span>
        <div style="display:flex;gap:6px;">
          <button type="button" id="sdiy-fill-bio" style="padding:5px 10px;border:none;border-radius:6px;background:#6366f1;color:#fff;cursor:pointer;">填入新简介</button>
          <button type="button" id="sdiy-revert-bio" style="padding:5px 10px;border:1px solid #818cf8;border-radius:6px;background:transparent;color:#c7d2fe;cursor:pointer;">回滚旧简介</button>
        </div>
      `;
      summaryBox.parentElement.insertBefore(bar, summaryBox);

      document.getElementById('sdiy-fill-bio').addEventListener('click', () => {
        summaryBox.value = bbcode;
        summaryBox.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.getElementById('sdiy-revert-bio').addEventListener('click', () => {
        summaryBox.value = oldSummary;
        summaryBox.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }
})();
