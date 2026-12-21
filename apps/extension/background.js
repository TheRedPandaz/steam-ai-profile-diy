// Background Service Worker (Manifest V3)
// 职责：管理 SyncJob 存储、自动下载导出包到 Downloads/SteamProfileDIY、打开 Steam 官方上传页

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'DISPATCH_SYNC_JOB') {
    const { apiOrigin, job } = msg;
    chrome.storage.local.set({ activeSyncJob: { apiOrigin, job, updatedAt: Date.now() } }, () => {
      // 自动下载所有切片到 Downloads/SteamProfileDIY/
      (job.files || []).forEach((f) => {
        const url = f.download_url.startsWith('http') ? f.download_url : `${apiOrigin}${f.download_url}`;
        chrome.downloads.download({
          url,
          filename: `SteamProfileDIY/${job.job_id}/${f.filename}`,
          conflictAction: 'overwrite',
          saveAs: false,
        });
      });

      // 打开 Steam 官方艺术作品上传页（2026-12 wg_hmac 后依然有效的官方入口）
      chrome.tabs.create({
        url: 'https://steamcommunity.com/sharedfiles/edititem/767/3/',
        active: true,
      });

      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === 'SAVE_STEAM_SNAPSHOT') {
    chrome.storage.local.set({ latestSteamSnapshot: msg.snapshot }, () => {
      // 查找是否已经打开本地工作台标签页，若有则直接推送
      chrome.tabs.query({ url: ['http://127.0.0.1:5173/*', 'http://localhost:5173/*'] }, (tabs) => {
        if (tabs.length > 0) {
          chrome.tabs.sendMessage(tabs[0].id, {
            type: 'PUSH_SNAPSHOT_TO_WEB',
            snapshot: msg.snapshot,
          });
          chrome.tabs.update(tabs[0].id, { active: true });
        } else {
          chrome.tabs.create({ url: 'http://127.0.0.1:5173/', active: true });
        }
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (msg.type === 'REPORT_UPLOAD_RESULT') {
    chrome.storage.local.get(['activeSyncJob'], async ({ activeSyncJob }) => {
      if (!activeSyncJob?.job) {
        sendResponse({ ok: false });
        return;
      }
      const { apiOrigin, job } = activeSyncJob;
      try {
        await fetch(`${apiOrigin}/api/sync/jobs/${job.job_id}/update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: job.token,
            status: msg.status || 'UPLOADED',
            message: msg.message || '已在 Steam 官方页完成上传',
            uploaded_item_id: msg.itemId || null,
          }),
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    });
    return true;
  }
});
