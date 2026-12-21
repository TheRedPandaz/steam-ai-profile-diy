# AGENTS.md — Steam AI 个人资料主题 DIY（AI Agent 极速上手手册）

> 任何 AI Agent（Claude Code / Codex / Cursor / Antigravity / Windsurf / Cline / OpenCode）拿到本仓库后，请先读本文件。你可以**直接用内置无头 CLI** 或 **启动 Web 1:1 编辑器 + MV3 插件** 帮用户落地完整的 Steam 主页美化需求。

## 1. 30 秒看懂项目结构
- `scripts/steam_diy_cli.py`：**AI Agent 首选入口**。一条命令完成「套用社区主题 → 自动抠图与 Light Wrap 融色 → 导出 ≤5MiB 静图/微动效 GIF → 生成整活 BBCode 简介」。
- `themes/`：**内置主题创意工坊**（`official-themes.json` 官方精选 + `community/*.json` 社区主题 + `SCHEMA.json` 规范）。任何优秀主题都可以 JSON 形式导入、预览和通过 PR 共享。
- `apps/api/`：FastAPI 后端（Python `.venv`，端口 `8765`），提供 Steam 主页导入、图像处理、FFmpeg 两遍 GIF 压缩、BBCode 校验、社区主题 CRUD 和 SyncJob 同步状态机。
- `apps/web/`：React 19 + TypeScript + Tailwind CSS 1:1 Steam 主页模拟器、创意工坊浏览器与主题编辑器（端口 `5173`）。
- `apps/extension/`：Chrome / Edge Manifest V3 同步插件（零密码、零 Cookie 权限），用于一键采集真实 Steam 主页、官方上传页自动注入长图参数与简介回填。
- `packages/steam-specs/`：共享 Steam 像素坐标与 2026-12 硬限常量。

## 2. 必须遵守的 Steam 2026-12 硬规则
1. **单文件硬上限 `5 MiB`（5,242,880 字节）**：不要按旧攻略的 8MB/10MB 导出，本仓库默认安全预算为 `4.72–4.85 MiB`。
2. **`wg_hmac` 上传签名限制**：2026-12 起旧 F12 改 `file_type=0/5/9` 伪装创意工坊/动图截图/指南已失效。**稳定可用的官方路径**是精选艺术作品（`630px`）与双联艺术作品（`506px + 9px 间隙 + 100px`，注意是 9px 不是旧教程的 8px），入口均为 `https://steamcommunity.com/sharedfiles/edititem/767/3/`。
3. **安全边界**：绝不索要用户 Steam 密码，绝不导出或向服务端发送 `steamLoginSecure` Cookie。上传与替换一律通过 `apps/extension` MV3 插件在用户自己的已登录页面完成。

## 3. AI Agent 替用户干活的最快路径（无头 CLI）

先确保 Python 环境已安装（只需一次）：
```bash
cd apps/api && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

### 常用命令（均支持纯 JSON 输出）
1. **查看社区创意工坊有哪些现成主题**：
   ```bash
   apps/api/.venv/bin/python scripts/steam_diy_cli.py themes list
   ```
2. **导入用户自己的 Steam 公开主页信息**：
   ```bash
   apps/api/.venv/bin/python scripts/steam_diy_cli.py import --query "<SteamID64或主页URL>"
   ```
3. **一句话帮用户生成整套展柜素材 + 整活简介**（例如套用星云紫绿透明风 + 用户立绘 + 动态 GIF）：
   ```bash
   apps/api/.venv/bin/python scripts/steam_diy_cli.py build \
     --theme nebula-rei-transparent \
     --fg "/path/to/character.png" \
     --format gif \
     --out "./output/my-profile"
   ```
4. **把别人分享的优秀主题添加到本地创意工坊**：
   ```bash
   apps/api/.venv/bin/python scripts/steam_diy_cli.py themes add --file "/path/to/cool-theme.json"
   ```

## 4. 启动可视化 1:1 工作台与浏览器插件
- 后端：`pnpm dev:api`（`http://127.0.0.1:8765`）
- 前端：`pnpm install && pnpm dev:web`（`http://127.0.0.1:5173`）
- 插件：Chrome / Edge 打开 `chrome://extensions` → 开发者模式 → 加载已解压的扩展程序 → 选 `apps/extension`。

## 5. 贡献新主题到创意工坊
按 `themes/SCHEMA.json` 格式将主题 JSON 放入 `themes/community/<your-theme-id>.json`（或在 Web 工作台「创意工坊」中点「保存当前方案到创意工坊」自动生成），提交 PR 即可让所有人一键套用预览。
