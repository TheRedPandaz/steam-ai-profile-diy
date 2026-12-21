# Steam AI 个人资料主题 DIY —— 多平台调研总览与架构方案

> 汇总自 4 路 Codex (`opencode-go/deepseek-v4.1-flash`) 并行调研报告，快照日期：2026-12-21。
> 原始分报告：
> - [01-steam-profile-mechanics.md](./01-steam-profile-mechanics.md) — Steam 底层布局、展柜规格、上传注入与 API 边界
> - [02-github-oss-landscape.md](./02-github-oss-landscape.md) — GitHub 15 个开源项目源码拆解与许可选型
> - [03-competitors-and-tutorials.md](./03-competitors-and-tutorials.md) — 竞品工具、B站/YouTube 生态与代做定价
> - [04-ai-tech-stack-and-architecture.md](./04-ai-tech-stack-and-architecture.md) — AI 融图/微动效、GIF 压缩与一键替换架构

---

## 一、核心事实与 2026-12 最新硬约束（先避坑）

1. **2026-12-02 Steam 上传签名变更（`wg_hmac`）**
   - 旧攻略里的 F12 改 `file_type=0`（创意工坊）、`file_type=5`（截图）、`file_type=9`（指南）已失效，提交后会被服务端强制归类为普通艺术作品。
   - **依然稳定可用**：
     - **精选艺术作品展柜（Featured Artwork，630px 宽）** 与 **普通艺术作品展柜（506 + 9 + 100px）** 的原生上传页 `/sharedfiles/edititem/767/3/` + 长图参数（`image_width=1000, image_height=1`）。
     - 指南展柜需走真实指南入口 `/sharedfiles/editguide/?appid=753`（单张 ≤ 2 MiB）。
2. **精确布局与体积规范**
   - 页面基准：1920px 背景居中、主内容区 976px、左列 652px、右列 288px。
   - **精选艺术作品（单张长图，最推荐）**：宽 `630px`，1920 背景坐标 `(495, 256)`。
   - **双联艺术作品**：左 `506px` `(495, 256)` + **9px 间隙**（不是旧教程的 8px）+ 右 `100px` `(1010, 256)`。
   - **单文件硬上限**：**5 MiB（5,242,880 字节）**，工程目标压到 `4.8–4.9 MiB`（旧教程的 8MB/10MB 已过时）。
   - **GIF 尾字节 `0x3B → 0x21`**：社区兼容技巧，应做成可选开关并保留 `0x3B` 母版。
3. **透明主题与整活简介原理**
   - Steam 不支持玩家上传自定义 CSS；透明卡片来自点数商店特殊个人资料包（如 Dying Light 2，10,000 点数，装备后再换回自定义背景与头像），或通过「裁切背景垫底烘焙」实现视觉透明融图（边缘抗锯齿比纯透明 GIF 更干净）。
   - 简介栏蓝色文字/整活排版依赖 Steam BBCode（`[h1]`/`[b]`/`[spoiler]`/`[url]` 等）与 Unicode 框线/不可见字符，不执行 JS。
4. **自动化与账号安全边界**
   - 官方 Steam Web API **全只读**（`GetPlayerSummaries` / `GetSteamLevel` / `GetBadges`），没有任何写个人资料或上传作品的接口。
   - 安全合规的「添加与替换」方案：利用用户自己已登录的浏览器会话（Chrome/Edge MV3 扩展或本地持久化浏览器上下文）在官方页面完成上传与展柜替换，**绝不收集密码或导出 Cookie 到服务端**。

---

## 二、现成开源生态与竞品格局（不重复造轮子）

### 1. 可直接复用的 MIT 开源资产
- **[Laz1do/steam-showcase-studio](https://github.com/Laz1do/steam-showcase-studio)**（MIT，99★，2026-12-21 活跃）：目前最完整的 Python 本地工作台——已含动态 DOM 坐标校准、AI 动漫抠图、Light Wrap 环境光融色、3D 视差动效、FFmpeg 两遍调色板 + gifsicle 压缩、Playwright 自动上传与装柜。
- **[222tihomir/Steam-Profile-Designer](https://github.com/222tihomir/Steam-Profile-Designer)**（MIT，2026-12-15）：React 19 + Chrome MV3——源码级实现了真实页面几何读取、Shadow DOM 1:1 预览、Canvas 透明挖空、`gifenc` 浏览器端 5MB 压缩与合规上传页助手。
- **[sapic/sapic](https://github.com/sapic/sapic)**（Steam.Design，MIT，326★）：经典 1920 坐标算法与平铺背景裁切参考。
- **[bbfox0703/SteamGifCropper](https://github.com/bbfox0703/SteamGifCropper)**（MIT）：`gifsicle` 二分压缩与多格切片算法参考。
- **许可避坑**：`steamcanvas`（AGPL-3.0）、`Ry1ex/SteamShowCase`（GPL-3.0）有传染性；无 LICENSE 项目禁止直接复制代码。

### 2. 商业竞品与机会窗口
- 海外已有 **SteamProfile.io**（订阅+令牌）与 **ShowcaseMaker**（$12.99 永久 Pro + AI 动画按次），国内主要停留在 B站教程 + 淘宝/闲鱼/B站工房（¥12–40 模板包，定制 ¥100–500+）。
- 玩家真正痛点：**手动从零做动态展柜需 4–12 小时、PS 融色发丝有白边、GIF 压不到 5MB、2026-12 后旧 F12 代码大量失效**。
- 差异化突破口：**AI 一键融图调色 + 可控微动效（呼吸/眨眼/发丝/粒子，保脸不崩）+ 1:1 导入当前主页实时预览 + 免 F12 一键同步替换与回滚**。

---

## 三、推荐产品形态与 P0–P2 落地架构

### 架构核心（双端解耦）
1. **制作与预览端（Web 工作台 / 本地桌面端）**
   - **导入现主页**：输入 SteamID / 个人资料链接 → 拉取头像、等级、徽章、当前背景（静态/动态 WebM）与展柜布局，1:1 渲染实时预览。
   - **AI 融图与编辑**：背景主色与光照提取 → 玩家传图或 AI 生图 → **BiRefNet（MIT）高精度抠图** → 去彩边 + Light Wrap 环境光融色 + 景深阴影 → 精确坐标无痕合成（默认同时提供「烘焙背景版」和「透明前景版」）。
   - **AI 文本/整活助手**：基于真实快照生成合规 BBCode 简介与自定义信息框排版。
   - **媒体压缩引擎**：FFmpeg（LGPL 两遍 `palettegen/paletteuse`）+ `gifsicle`（独立进程）自适应帧率/色数二分压缩，100% 卡在 `≤ 4.9 MiB`，可选 `0x21` 尾字节。
2. **同步与替换端（Chrome/Edge MV3 扩展 或 本地伴生器）**
   - 复用用户自己的 Steam 登录态，零密码/零 Cookie 外泄。
   - 自动下载导出包 → 填充官方上传页（支持精选艺术作品 / 双联艺术作品 / 简介更新）→ 替换目标展柜槽位 → 保存变更前快照支持一键回滚。

### 分期路线
- **P0（最小可用闭环）**：导入现有主页 → 精选艺术作品（630px）& 双联艺术作品（506+9+100px）静态/基础动效融图 → AI 抠图融色 + 整活简介生成 → 5MB 合规导出 → MV3 扩展/本地助手一键上传与替换。
- **P1（核心溢价能力）**：局部可控微动效（程序化 2.5D 呼吸/眨眼/发丝/粒子默认 + 可选 I2V 首尾帧无缝循环）、动态 WebM 背景循环同步、多套主题方案切换。
- **P2（商业化与生态）**：自有版权模板库、创作者/代做接单工作台、一键换装分享码。
