// 桥接本地 Web 工作台 (127.0.0.1:5173) 与 MV3 扩展

window.addEventListener('message', (event) => {
  if (event.origin !== window.location.origin) return;
  if (event.data?.type === 'STEAM_DIY_DISPATCH_JOB' && event.data.job) {
    chrome.runtime.sendMessage({
      type: 'DISPATCH_SYNC_JOB',
      apiOrigin: event.data.apiOrigin || window.location.origin,
      job: event.data.job,
    });
  }
});

// 接收从 Steam 主页采集并推送过来的真实快照
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'PUSH_SNAPSHOT_TO_WEB' && msg.snapshot) {
    window.postMessage(
      {
        type: 'STEAM_DIY_DOM_SNAPSHOT',
        snapshot: msg.snapshot,
      },
      window.location.origin
    );
  }
});

// 页面初次加载时检查是否有待导入的快照
chrome.storage.local.get(['latestSteamSnapshot'], ({ latestSteamSnapshot }) => {
  if (latestSteamSnapshot) {
    window.postMessage(
      {
        type: 'STEAM_DIY_DOM_SNAPSHOT',
        snapshot: latestSteamSnapshot,
      },
      window.location.origin
    );
  }
});
