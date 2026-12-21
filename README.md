# Steam AI 个人资料主题 DIY（Agent-Ready + 主题创意工坊）

一个专为玩家与 **AI Agent** 打造的 Steam 个人资料主题制作、1:1 实时预览、社区主题创意工坊与零密码一键同步项目。

## 给任意 AI Agent 极速上手（Clone 即用）
无论你使用 **Claude Code、Codex、Cursor、Antigravity、Windsurf、Cline 还是 OpenCode**，从 GitHub clone 本仓库后直接把文件夹交给你的 AI Agent，它会自动读取 [AGENTS.md](./AGENTS.md)、[CLAUDE.md](./CLAUDE.md)、[.cursorrules](./.cursorrules) 与 [.agents/skills/steam-profile-diy/SKILL.md](./.agents/skills/steam-profile-diy/SKILL.md)，立刻调用内置无头 CLI 帮你干活：

```bash
# 1. 查看创意工坊有哪些社区/官方主题
apps/api/.venv/bin/python scripts/steam_diy_cli.py themes list

# 2. 一句话套用主题 + 抠图融色 + 输出 ≤5MiB 动图/静图展柜包 + 整活简介
apps/api/.venv/bin/python scripts/steam_diy_cli.py build \
  --theme nebula-rei-transparent \
  --fg "/path/to/your-character.png" \
  --format gif \
  --out "./output/my-steam-profile"

# 3. 导入别人分享的优秀主题到创意工坊
apps/api/.venv/bin/python scripts/steam_diy_cli.py themes add --file "/path/to/theme.json"
```

## 内置主题创意工坊（Theme Workshop）
- **浏览与一键套用**：Web 工作台右侧自带「创意工坊」，内置 4 套官方精选主题，点一下即可 1:1 预览到你的 Steam 主页上。
- **添加/分享别人的主题**：支持在网页里直接粘贴主题 JSON 导入、把你调好的主题一键保存到 `themes/community/<id>.json`，或提 GitHub PR 共享给所有玩家（规范见 [themes/SCHEMA.json](./themes/SCHEMA.json)）。

## 可视化工作台与 MV3 同步插件启动

### 1. 启动后端 API（端口 8765）
```bash
pnpm dev:api
```

### 2. 启动前端 1:1 工作台（端口 5173）
```bash
pnpm install && pnpm dev:web
```
浏览器打开 `http://127.0.0.1:5173` 即可使用。

### 3. 加载 Chrome / Edge MV3 同步插件（零密码/零 Cookie 外泄）
1. 打开 `chrome://extensions`（或 `edge://extensions`）→ 开启「开发者模式」
2. 点击「加载已解压的扩展程序」→ 选择 `apps/extension`
3. 在你的 Steam 主页点插件图标即可一键采集真实页面到工作台；导出后点击「一键同步到 Steam」即可自动下载并拉起官方长图上传助手。

## 项目目录
- `AGENTS.md` / `CLAUDE.md` / `.cursorrules` / `.agents/skills/` — 跨 AI Agent 标准化指令与 Skill
- `scripts/steam_diy_cli.py` — AI Agent 专用一键无头 CLI
- `themes/` — 创意工坊官方精选 (`official-themes.json`)、社区主题 (`community/*.json`) 与 Schema
- `apps/api` — FastAPI 后端（Steam 导入、抠图融色、FFmpeg 两遍 ≤5 MiB 压缩、BBCode 校验、创意工坊 CRUD、SyncJob）
- `apps/web` — React 19 + Tailwind CSS 1:1 Steam 个人资料模拟器与创意工坊工作台
- `apps/extension` — Chrome / Edge MV3 同步助手
- `packages/steam-specs` — Steam 2026-12 布局坐标与 5 MiB 硬限常量
- `research/` — 多平台调研报告（Steam 规则 / GitHub 开源 / 竞品与代做 / AI 架构）
