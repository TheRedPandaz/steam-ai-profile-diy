# HANDOFF.md — 会话交接单（Steam AI 个人资料主题 DIY）

> 更新时间：2026-12-22 03:15 | GitHub 仓库：`https://github.com/TheRedPandaz/steam-ai-profile-diy`（分支 `main`）

## 1. 当前已完成状态（全部已实测并推送 `main`）

### 多平台调研资产（`research/`）
- `00-summary-and-plan.md` + 4 路 `opencode-go/deepseek-v4.1-flash` Codex 原始调研报告（Steam 底层机制与 2026-12-02 `wg_hmac` 变更、15 个 GitHub 开源项目源码拆解、竞品与 B站/YouTube/代做定价、AI 视觉与一键同步架构）。

### 核心应用（Monorepo）
1. **Web 工作台（`apps/web`，React 19 + TypeScript + Vite + Tailwind CSS v4，端口 `5173`）**
   - **完整多视图分栏架构**：最左侧主导航栏（`DIY 工作台`、`导出与同步`、`创意工坊 / 社区`、底部连接状态与社区账号登录/注册）。
   - **真实 1:1 Steam 主页内嵌镜像（`LiveSteamFrame.tsx`）**：输入任意 Steam 链接/SteamID64（自动清洗 `?query`/`#hash`）直接将真实 Steam 主页框入画布，不跳转不遮挡 UI；支持自适应缩放、**全屏「真实网页预览」+「闪回 DIY 界面 (ESC)」**、「按住对比原主页」。
   - **交互式元素点选与来源识别（`ElementInspector.tsx`）**：点击预览中任意模块（头像框、头像、简介、展柜、徽章、背景、特殊透明主题）自动判定 `Steam 商店` vs `自定义 DIY`，实时解析 `AppID` 对应的 Steam 真实游戏名，徽章直达 `/my/gamecards/<appid>/`（批量买卡合成）与 SteamCardExchange，背景/头像框/主题直达社区市场与点数商店。
   - **Apple 透明毛玻璃全局 UI & Steam 点数自动统计（`index.css` + `PointsCostSummary.tsx` + `points_estimator.py`）**：全站升级为苹果液态透明毛玻璃（深空弥散光晕底座 + `backdrop-filter: blur/saturate` + 镜面高光描边）；打开工作台默认自动加载用户主页并自动统计主页所需 Steam 点数（通过官方 `ILoyaltyRewardsService/QueryRewardItems/v1` 实查背景/头像框/动态头像/透明资料包精确点数 + 核算额外展柜与展柜升级 Lv.2/Lv.3 点数，支持展开明细并直达单品点数商店）。
   - **全槽位 Steam DIY、精细点击预览台与多展柜独立编辑（`ElementInspector.tsx` + `SelectedPartPreview.tsx` + `MiniProfileModal.tsx`）**：去除重复按钮与冗长文案，新增分组筛选（`全部 / 可DIY / 商店`）与点击自动平滑定位；右侧配备精细预览舞台（创意工坊 5 连全切片拆解、双联 506+100 主副拆解、截图 4 连、原图 vs DIY 实时对比与高清灯箱、头像+头像框 1:1 咬合预览、动态背景视频播放 + 976px 安全线、徽章/成就多图标网格、自定义信息框就地编辑），以及滑块参数区一键**「恢复默认」**。
   - **独立全屏「主题创意工坊」（`WorkshopPage.tsx`）**：3 列社区画廊，支持标签/搜索、点赞收藏、一键实时预览/导入 DIY、复制分享 JSON、粘贴导入他人 JSON、发布当前方案到社区。
2. **FastAPI 后端（`apps/api`，Python `.venv`，端口 `8765`）**
   - Steam 公开资料抓取（`steam_importer.py`）、真实主页镜像与全槽位多展柜侦测注入（`steam_mirror.py`）、AppID 真实游戏名解析（`/api/steam/resolve-asset`）。
   - 图像处理与融色（`image_pipeline.py`：原生 Alpha / 可选 `rembg` / 边缘泛洪 + Light Wrap 环境光融色 + 精选 `630px` / 双联 `506+9+100px` / 创意工坊 `5×150px` / 截图 `506+3×100px` / 指南 `4×150px` 精确切图 + `184×184` 头像生成）。
   - 合规媒体导出（`media_exporter.py`：静态 PNG / 程序化呼吸+星尘微动效 GIF，FFmpeg 两遍 `palettegen/paletteuse` 自适应降色严格 `≤ 5 MiB` / 指南封面 `≤ 2 MiB`，可选 `0x3B → 0x21` 尾字节补丁、创意工坊 `100px` 透明垫片与高度回写、随包打包头像与信息框 BBCode 文本）。
   - 生产级账号与社区持久化（`database.py` + `models.py` + `auth.py` + `theme_workshop.py` + `sync_jobs.py`）：邮箱注册/登录（`scrypt` + JWT）、Steam OpenID 2.0 一键登录验签、SQLAlchemy（生产 PostgreSQL 16 / 本地零配置 SQLite 自动回退）。
   - 生产部署套件：`apps/api/Dockerfile`（内置 `ffmpeg` + `gifsicle`）、`docker-compose.yml`、`.env.example`、`docs/DEPLOYMENT.md`。
3. **Chrome / Edge MV3 同步插件（`apps/extension`）**
   - 零密码/零 Cookie 权限；支持采集真实主页到工作台、在官方上传页 `/sharedfiles/edititem/767/3/` 自动注入 `image_width=1000, image_height=1` + GIF `0x21` 补丁、捕获 `publishedfileid`、简介页一键填入与回滚。
4. **跨 AI Agent 套件**
   - `AGENTS.md`、`CLAUDE.md`、`.cursorrules`、`.agents/skills/steam-profile-diy/SKILL.md` 与一键无头 CLI `scripts/steam_diy_cli.py`。

## 2. 关键硬约束（下一会话必守）
- **Steam 2026-12 规则**：单文件硬上限 `5 MiB`（5,242,880 B）；双联艺术作品间隙为 **9px**（506+9+100px）；`wg_hmac` 已封堵旧 F12 改 `file_type=0/5/9`，稳定上传入口为 `/sharedfiles/edititem/767/3/`。
- **镜像页安全细节**：`steam_mirror.py` 用 `re.sub` 注入脚本时必须用 `lambda`（禁止直接拼含 `\d` 的字符串，否则触发 `re.PatternError`）。
- **交付门禁**：任何 UI/交互改动在回复前，须执行 `pnpm build:web` 并在 Ego Lite 实测验证；变更后及时推送 `origin/main`。

## 3. 下一阶段建议优先级（P1）
1. **接入真 AI 抠图（BiRefNet ONNX）与 AI 生图/局部微动效（发丝/眨眼/2.5D 视差）**，替换当前兜底泛洪抠图，显著提升复杂发丝与半透明边缘质量。
2. **真实 Steam 账号端到端实测 MV3 同步插件**：在 `apps/extension` 上实跑「导出 → 官方上传页提交 → 展柜装配与回滚」闭环。
3. **社区上线完善**：接入 Cloudflare R2 / OSS 持久化用户上传封面图与导出包（带 24h 自动过期）、Redis 异步媒体导出队列（Arq/Celery）与社区内容审核开关。
4. **本地快速启停**：
   - 后端：`pnpm dev:api`（`http://127.0.0.1:8765`）
   - 前端：`pnpm dev:web`（`http://127.0.0.1:5173`）
