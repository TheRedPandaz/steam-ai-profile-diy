const msgEl = document.getElementById('msg');

document.getElementById('btn-scrape').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab || !tab.url || !tab.url.includes('steamcommunity.com')) {
      msgEl.style.color = '#fb7185';
      msgEl.textContent = '请先切换到你的 Steam 个人资料页面！';
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_STEAM_PROFILE' }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        msgEl.style.color = '#fb7185';
        msgEl.textContent = '采集失败，请刷新 Steam 主页后重试。';
        return;
      }
      msgEl.style.color = '#34d399';
      msgEl.textContent = `已采集「${res.snapshot.persona_name}」并推送到工作台！`;
    });
  });
});

document.getElementById('btn-studio').addEventListener('click', () => {
  chrome.tabs.create({ url: 'http://127.0.0.1:5173/' });
});

document.getElementById('btn-upload').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://steamcommunity.com/sharedfiles/edititem/767/3/' });
});
