# Steam 个人资料美化开源生态调研报告

**数据取样**：2026-12-21（GitHub API `pushed_at` / `stargazers_count`，实时值会变化）
**检索方式**：`gh search repos`、`gh search code`、`gh api search/repositories` + `gh api repos/<owner>/<repo>` 核实元数据，核心项目克隆源码逐文件核对
**覆盖关键词**：`steam profile artwork`、`steam.design`、`sapic`、`steam artwork cropper`、`steam profile background`、`steam artwork uploader`、`steam showcase`、`steam profile gif`、`steam profile animated`、`topic:steam-profile / steam-artwork / steam-showcase / steam-design` 等
**重要纠偏**：GitHub 同名项目 `sapicd/sapic` 是高星 Flask 图床，与 Steam 美化无关；真正的 Steam.Design 是 `sapic/sapic`，报告中已剔除误匹配项。

---

## 一、代表性项目总表（15 个）

| # | 项目 | Star / Fork | 最近 push | 技术栈 | 许可 | 核心功能 |
|---|---|---|---|---|---|---|
| 1 | [sapic/sapic](https://github.com/sapic/sapic) | 326 / 34 | 2026-10-31 | TypeScript、SolidJS、Vite、FFmpeg.wasm、JSZip | **MIT** | Steam.Design 本体；将 Steam 背景裁成 Artwork / Featured / Avatar；动态背景可转 MP4/WebM/GIF 并打包 ZIP |
| 2 | [sapic/avatarcropper](https://github.com/sapic/avatarcropper) | 139 / 22 | 2024-01-17 | TypeScript | 未声明 | 快速头像裁切工具 |
| 3 | [sapic/Steam-Design-Extension](https://github.com/sapic/Steam-Design-Extension) | 11 / 8 | 2025-12-06 | JavaScript、Preact、Chrome MV2 content script | 未声明 | Steam Profile Assistant；市场/库存页加 Steam.Design 跳转，上传页辅助批量上传 |
| 4 | [Laz1do/steam-showcase-studio](https://github.com/Laz1do/steam-showcase-studio) | 99 / 0 | 2026-12-21 | Python 3.10+、本地 Web UI、CLI、FFmpeg、gifsicle、Playwright、可选 ONNX | **MIT** | 当前最完整综合工具：五类展柜切片、GIF 压缩/字节修补、交互预览、AI 抠图、自动上传并装柜 |
| 5 | [mtmzorro/steam-design-tools](https://github.com/mtmzorro/steam-design-tools) | 33 / 2 | 2023-01-06 | JavaScript、React、Chrome 扩展 | **MIT** | 在真实 Steam 个人主页替换背景/展柜做预览；支持市场、库存、点数商店背景收集 |
| 6 | [P1ayer4312/steam-artwork-cropper](https://github.com/P1ayer4312/steam-artwork-cropper) | 24 / 2 | 2025-10-22 | JavaScript、Webpack、gifuct-js、gif.js、JSZip | 未声明 | 静态站；Artwork / Featured / Screenshot / Workshop 裁切与 GIF 重编码 |
| 7 | [bbfox0703/SteamGifCropper](https://github.com/bbfox0703/SteamGifCropper) | 7 / 0 | 2026-11-29 | C#/.NET 10 WinForms、Magick.NET、FFmpeg、gifsicle | **MIT** | 766/774px 五格 GIF 切割、100px 透明补边、`0x3B→0x21`、gifsicle 自动压到 5MB、MP4→GIF 及大量 GIF 特效 |
| 8 | [ACF137/SteamProfile](https://github.com/ACF137/SteamProfile) | 6 / 0 | 2026-10-15 | C#、WinForms、FFmpeg | **Apache-2.0** | MP4→GIF；Workshop Mode 自动拆 5 份；Steam 兼容尾字节修补；全程本地 |
| 9 | [Ry1ex/SteamShowCase](https://github.com/Ry1ex/SteamShowCase) | 4 / 0 | 2023-11-13 | Python、FFmpeg | **GPL-3.0** | 视频→GIF→5 等分；调 FPS/质量适配 5MB；改 GIF 尾字节；最长 10 秒 |
| 10 | [ve1lchen/steam-cropper](https://github.com/ve1lchen/steam-cropper) | 3 / 1 | 2026-12-05 | 纯浏览器 JavaScript、gifenc、gifuct-js | 未声明 | Featured 630px / 双联 506+100px(8px 缝)；保留 GIF 帧延迟与循环；调色板 256/128/64 降档压缩 |
| 11 | [dumbapplee/steamcanvas](https://github.com/dumbapplee/steamcanvas) | 2 / 1 | 2026-11-02 | React 19、TypeScript、Vite、Express 5、Canvas、gifuct-js、gifenc、JSZip | **AGPL-3.0**（仓库 `LICENSE` 文件正文确认，API 因定制头返回 NOASSERTION） | 本地优先资料编辑器：载入公开资料、编辑头像/背景/头像框/主题/展柜、GIF 导出、1×5/2×5/3×5 展柜、ZIP+HTML 导出 |
| 12 | [222tihomir/Steam-Profile-Designer](https://github.com/222tihomir/Steam-Profile-Designer) | 0 / 0 | 2026-12-15 | TypeScript、React 19、Vite、Chrome MV3、Canvas、gifenc、gifuct-js | **MIT** | 真实 Steam 页 1:1 预览、图层/透明挖空/GIF 合成、视频背景抓帧、GIF 5MB 压缩、上传页参数助手 |
| 13 | [ZZZ-Phaethon-666/steam-showcase-uploader](https://github.com/ZZZ-Phaethon-666/steam-showcase-uploader) | 0 / 0 | 2026-12-21 | JavaScript、Chrome/Edge MV3 | **MIT** | 将 GIF 竖条发布为 Steam Workshop 展柜物品；走 Steam 网页聊天内部协议；建议 126×354、每行 5 格 |
| 14 | [Dxrmy/steam-long-artwork-uploader](https://github.com/Dxrmy/steam-long-artwork-uploader) | 1 / 0 | 2026-12-09 | Python、requests | **MIT** | 用浏览器 cookies 直接 HTTP 上传长艺术作品/截图；上传时强制 `image_height=1` 绕过尺寸限制 |
| 15 | [ratott/profile-preview](https://github.com/ratott/profile-preview) | 2 / 1 | 2023-06-23 | JavaScript、浏览器扩展 | 未声明 | 在真实 Steam 资料页顶部加工具条，输入 URL 即替换背景；支持 png/jpg/jpeg/mp4/webm |

**补充候选（未列入主表、未逐一深读）**：`snawsdesigns/Artwork-Profiles-Uploader`（MIT，2★）、`sweety1lime/profile-editor`（MIT，浏览器展柜裁切+GIF≤5MB）、`WitchAtaraxia/Steam-Showcase-Toolkit`（GPL-3.0，2★）、`sapic/steam-text-center`（12★，文本展柜居中）、`sapic/sapic-ne`（MIT，6★，旧桌面版，已归档）、`pedropablochavez/steam-showcase-builder`（3★）、`coyudev/SteamArtworkCreator`（MIT，1★）、`niconicosnek/gif_divider`（Python 竖切 5 份）。

**明确排除**：`Mateo-Costas/Steam-Workshop-Art-Maker` 虽在 GitHub 公开源码，但 README 明确声明“not open source”，不能当作开源代码复用。

---

## 二、核心项目深度拆解

### 1. `sapic/sapic`（Steam.Design，MIT）——静态裁切与 FFmpeg.wasm 的参考实现

**（1）裁切坐标公式**

源码位于 `src/stores/index.ts` 的 `downloadZip`。核心变量：

```ts
const halfWidth = Math.floor(store.bgSize.w / 2)
```

固定裁剪表（`bgSize` 为背景图除以当前缩放后的实际像素尺寸）：

| 输出文件 | x 公式 | y | 宽 | 高 |
|---|---|---|---|---|
| `Artwork_Middle.png` | `halfWidth - 465` | `256` | `506` | `repeating ? 950 : 2000` |
| `Artwork_Right_Top.png` | `halfWidth + 50` | `256` | `100` | 同上 |
| `Artwork_Featured.png` | `halfWidth - 465` | `256` | `630` | 同上 |
| `Avatar.png` | `halfWidth - 462` | `36` | `164` | `164` |

- **1920px 宽背景**：`halfWidth=960` → Artwork 主图 `x=495`、右图 `x=1010`、Featured `x=495`、Avatar `x=498`。
- 验证双联间隔：`1010 - (495 + 506) = 9px`，即 `506 + 9 + 100 = 615px`。
- 触发平铺条件：`bgSize.h === bgSize.w && bgSize.h === 512`（针对 Steam 512×512 重复背景）；但 `ImagePreview.tsx` 对“正方形且小于 700px”一律 `background-repeat: repeat`，两处判定阈值并不一致，复用时建议统一。
- `src/utils/cropImage.ts` 的平铺处理：先把 512 小图按 `w * ceil(1000/w)`、`h * ceil(2000/h)` 铺满 1000×2000，再按每块 tile 绘制；普通图直接用 Canvas/OffscreenCanvas 裁切；负 `x/y` 从原图右/下边缘回绕（`x = r.x < 0 ? r.x + orig.w : r.x`）；`ctx.imageSmoothingEnabled=false` 避免缩放模糊。
- 源码注释称该坐标表于 2026-10 在 1280–2560 宽度、多种主题下实测。

**（2）1:1 预览的实现程度**

`ImagePreview.tsx` 是**高保真近似还原，而非 Steam 真实 DOM 克隆**：

- `.profile__preview` 宽度自适应但有 `min-width: 976px`；`.profile__preview-container` 固定 `976px` 居中，背景图 `background-position: 49.999% 0`。
- `.profile__preview-bg` 绝对定位居中、`z-index: -1`；小方形背景重复平铺；视频用 `<video muted autoplay loop>` 按 `bgSize.w/h` 显示。
- `Overlay.tsx` 叠加一张 976px 宽的 SVG，`height = imageHeight + 90`，`fill="#12151a"`、`opacity="0.5"`，通过 `fill-rule="evenodd"` 在遮罩上挖出大作品、小作品、头像窗口——用半透明深色遮罩模拟 Steam 的半透明面板与透明主题观感。
- `IndexPage.tsx` 用 `transform: scale()` 整体缩放（桌面默认 75%、移动端 25%），配合 `ResizeObserver` 居中。
- `BgPrealoader.tsx` 用隐藏 `<img>/<video>` 取 `naturalWidth/Height`；视频宽度 >1920 时按 1920 等比记录；`steamMediaUrl.ts` 识别 Steam 各 CDN、`/community_assets/images/items/`、`/economy/profilebackground/items/`、`/economy/image/` 及 jpg/png/webm/mp4。

**（3）动态背景与 GIF 管线**

- 使用 **FFmpeg.wasm 单线程 core**（`@ffmpeg/core@0.12.10` + `@ffmpeg/ffmpeg@0.12.15`，`/ffmpeg/ffmpeg-core.{js,wasm}` 约 42MB）。每次转换新建 worker，但共享一次 core 下载；源视频取一次后 `slice()` 复制给各 worker。
- `src/components/pages/converter/convert.ts`：
  - 输入先 `scale='min(iw\,1920)':-2`，把 4K 等先等比压到宽 1920；
  - 裁切：`scale…,crop=${w}:min(ih-${y}\,${h}):${x}:${y}`；
  - 输出 **MP4**：`-c:v libx264 -crf 5 -an`；
  - 输出 **WebM**：`-b:v 0 -crf 30 -row-mt 1 -an`；
  - **GIF** 仅在手动 Converter 页可选，仍走同一 FFmpeg 路径，没有 gifsicle；UI 注释直言 “GIF - looks like shit, but maybe you need it”。
- 自动下载 ZIP 时，每个视频裁剪项会创建转换任务，统一输出 `.mp4`（文件名把 `.png` 换成 `.mp4`）；普通图片走 Canvas。**没有帧间调色板优化、体积二分搜索或 `0x21` 尾字节修补**，GIF/动态压缩能力明显弱于专门工具。
- 源视频请求失败时回退 `/img/` CORS proxy；`createImageBitmap(..., {colorSpaceConversion:'none', premultiplyAlpha:'none'})` 保持像素不被预处理。

**（4）上传能力**

`sapic/sapic` 本体**没有任何上传器**，只产出 ZIP。同组织扩展 `Steam-Design-Extension` 补上传，见下文第四节。

---

### 2. `Laz1do/steam-showcase-studio`（MIT）——目前最完整的“切片 + 压缩 + 装柜”全链路

项目很新（2026-12-07 创建，当天仍在 push），99★ 增长很快；源码规模与工程完整度显著高于多数同类，但成熟度和长期维护稳定性仍需观察。

**（1）展柜规格与背景坐标**（`scripts/core/specs.py`）

基准：背景宽 1920，默认 header 224，内容 padding 16，首个展柜容器 `y=240`，`half_w = bg_w // 2`。

| 展柜 | 画布宽 | 切片布局 | 背景起点 (1920) | 备注 |
|---|---|---|---|---|
| Featured | 630 | 单图 630 | `x=495, y=256` | 256 = 240 + 15 pad + 1 border |
| Artwork | 615 = 506+9+100 | 主图 `(0,506)`，右图 `(515,100)` | `x=495, y=256` | 右图绝对 `x=1010` |
| Screenshot | 同 Artwork | 同上 | `x=495, y=301` | 比 Artwork 低 45px；上传 `file_type=5` |
| Workshop | 766 = 5×150+4×4 | 5 片 x = `0,154,308,462,616`，每片宽 150，显示约 122 | `x=496, y=380` | 每片底部补 100px 透明；774 变体 x = `0,155,311,467,623`，宽 150/151、gap 6 |
| Guide | 612 = 4×150+3×4 | 4 片 x = `0,154,308,462`，宽 150 | `y=376` | 底补 100px 透明；封面硬上限 2MB，`file_type=9` |
| Avatar | 164 | 单图 | `x=498, y=36` | `offset_x_from_center=-462` |

通用计算：

```text
x = floor(bg_w / 2) + bg_offset_x_from_center + bg_dx
y = bg_offset_y + bg_dy
```

- `bg_offset_x_from_center`：Featured/Artwork/Screenshot 为 `-465`，Workshop 为 `-464`，Avatar 为 `-462`。
- `compute_bg_showcase_box` 做边界 clamp；Workshop 显示宽用 626（`5×122+4×4`）而非画布宽 766。
- **动态校准** `resolve_calibrated_bg_coords`：不盲信常量，而是读取真实页面的 header 高度、目标槽位、`.profile_customization` 的 `getBoundingClientRect()` 推算 `effective_y = content_top_rel + inner_offset_y`；若页面拉伸了 `.full_width_background`（2K/4K 背景不按 1920 比例），会给出警告。这是比固定 256 更稳的做法。
- 设计上支持 2K/4K 壁纸先缩到 1920 基准再套坐标。

**（2）1:1 预览**

采用“本地 Web 工作台 + 可选 Playwright 读取真实 Steam 页面校准”的混合路线：坐标常量是默认值，真正落地时用持久化浏览器上下文读取实际 DOM 位置再修正。相比纯 mock，能吸收 Steam 主题/分辨率差异；代价是依赖浏览器与登录态。

**（3）GIF / 视频管线**（`scripts/core/gif_encoder.py`）

- 体积约束：Workshop/作品类 **5MB 硬上限**（`5×1024×1024`），默认目标 4.90MB；Guide 2MB。
- 编码：Python 调系统 **FFmpeg**（非 WASM），`palettegen + paletteuse` 两遍法，`+transdiff` 保留透明通道差异，保留 1 个透明色槽，`stats_mode=full`，支持 bayer/none/sierra/floyd 抖动。
- 体积搜索：先按调色板阶梯 `255 → 192 → 128 → 96 → 64 → 48 → 32 → 24` 降色；必要时用 **`gifsicle -O2 --lossy=45/100`** 救援（需保帧时间线时降为 `-O1`）；仍超限再降 FPS：`30 → 24 → 20 → 16 → 15 → 12 → 10 → 8 → 6`。
- 时间轴：用 Bresenham 分配厘秒帧延迟，保证循环总时长不漂移；带运动自适应静态帧合并和像素中值时域稳定化（阈值 8/10/12）。
- Workshop 专属后处理：底部补 100px 透明、重写 GIF 逻辑高度、尾字节 `0x3B → 0x21`。

**（4）上传器**（`scripts/core/uploader.py`）

- **Playwright 持久化 Microsoft Edge profile**（`~/.steam-showcase/edge_profile`），用户首次手动扫码/登录，后续复用登录态，不把密码交给工具。
- 打开 `https://steamcommunity.com/sharedfiles/edititem/767/3/`，`set_input_files` 上传附件；页面 JS 把 `image_width=1000, image_height=1` 并移除 id 防 Steam 覆盖；填标题、勾版权确认、调 `SubmitItem(false)` 或点按钮；等待跳转 `filedetails/?id=...`。
- 自动装柜到 `steamcommunity.com/my/edit/showcases`，按展柜类型 ID 匹配（screenshot=7、workshop=12、artwork=13、vinyl=15、guide=16、featured=22）或指定槽位。
- 官方指南走 `https://steamcommunity.com/sharedfiles/editguide/?appid=753`，可创建并自动收藏。
- 仓库另带 `scripts/steam_auto_upload.user.js`（Tampermonkey 风格助手），README 明确提醒 Steam 的 `wg_hmac` 可能使旧 Workshop/Screenshot 控制台技巧失效。

---

### 3. `bbfox0703/SteamGifCropper`（MIT）——桌面端 GIF 切片与 gifsicle 体积适配的最清晰样本

C#/.NET 10 WinForms，Windows 10 1809+，Magick.NET + FFmpeg + gifsicle，纯本地无上传。

**（1）766 / 774 五切公式**（`src/Core/GifProcessor.cs`）

- **766px 版**：`(0,149), (154,303), (308,457), (462,611), (616,765)` → 每片 150px 宽，4px gap。
- **774px 版**：`(0,149), (155,305), (311,461), (467,617), (623,773)` → 总宽 774，宽片 150/151，gap 6。
- `HeightExtension = 100`：每片底部扩展 100px **透明**区域，保留原始帧延迟与定时。
- 注意切片输出宽 150 而 Steam 实际显示约 122px，透明边距让五片在视觉上无缝拼接。

**（2）压缩与尾字节修补**

- `GifSizeFitter`：对 `(colors, lossy)` 做**二分搜索**，把每片压到目标体积；默认 `MaxLossy=200`、`LossyStep=10`。
- `GifsicleWrapper`：命令行前缀 `--optimize={n} --colors={n} --lossy={n}`，抖动模式 `ro64 / o8 / -f`。
- **尾字节**：支持 `0x3B → 0x21` 批处理；也支持反向 `0x21 → 0x3B` 是为了让 ImageMagick 能解码已修补文件，处理后再恢复 `0x21`。
- **MP4→GIF**：FFmpegCore 调 FFmpeg，关键参数 `-pix_fmt rgb8`、`-an`，可设 seek / duration / fps；需系统 PATH 中有 FFmpeg。
- 额外内置大量 GIF 动效：拼接、合并、Overlay、滚动、格网、拉霸机、流沙、水波、风吹、下雨、灌水、A→B Morph、反向、FPS/尺寸调整等。

---

### 4. `222tihomir/Steam-Profile-Designer`（MIT）——真实页 1:1 预览、透明挖空与纯浏览器 GIF 合成的最佳参考

0★ 的小众项目，但源码结构完整（`src/shared/{geometry,render,gif-encode,video-frames,steam/page,upload}.ts` + MV3 content scripts），适合做架构蓝本。

**（1）真实页面几何读取**

- `steam/page.ts` 用 `getComputedStyle` 读取真实背景元素的 `background-image / size / position / repeat / attachment`，支持 `cover/contain`、tile、full-width、fixed；同时检测 SPM 的 `.profile_animated_background video`。
- 读取真实展柜 rect、`.profile_customization`、`.myworkshop_showcase`、`.screenshot_showcase_primary img`、`.showcase_content img`、`.profile_leftcol`，输出 `paintScale`（背景位图到视口 CSS 像素的缩放）与 `displayScale`。
- 固定基准常量：`PROFILE_BACKGROUND_WIDTH=1920`、`contentWidth=976`、`PROFILE_COLUMN_X=(1920-976)/2+12=484`、`headerHeight=202`、`headerGap=22`、`columnsPaddingTop=16`，故首展柜顶部 `202+22+16+16=256`，与 Steam.Design 的 495/256 对齐。
- 展柜定义：Featured 630（内边距 11,16）；Artwork 615 = 506@x0 + 100@x515；Screenshot 同双片但 `inner y=61`、`fileType=5`；Workshop 用 `126.4` 列步距、`2px` 边距、五片各约 `122.4px`，总显示宽约 626–628px——项目自己也声明这是实测近似，真实布局以页面测量为准。
- `projectSlotRect` / `planSlices`：背景被页面拉伸时，按 `ratio = display / paint` 同时缩放槽位与切片，`outWidth = slice.width * exportScale`，裁剪矩形 `x = slot.x + slice.x * display/paint`、`w = slice.width * display/paint`。这解决了非 1920 铺满/全宽背景下的坐标漂移。

**（2）Shadow DOM 1:1 覆盖层与透明主题模拟**

- 覆盖层挂在 Shadow DOM：`position: fixed; inset: 0; z-index: 2147483000; pointer-events: none`，隔离 Steam 全局 CSS，同时 Canvas 直接画在真实展柜锚点处，实现“在真实 Steam 页面上所见即所得”。
- `render.ts`：Project 有 `cutouts`（x/y/w/h/radius/feather）。先在 Canvas 画 1920 宽背景 plate，再用 `globalCompositeOperation='destination-out'` + 圆角矩形/`blur(feather/2)` mask **挖出真正透明窗**，随后把独立图层按 blend / opacity / rotation / flip 绘制到 plate 上。导出时按 1×/2× 重渲染，透明区域真实进入 PNG/GIF——比 CSS 半透明遮罩更接近 Steam 透明主题的最终合成效果。
- 多图层可拖拽、缩放、旋转；项目存 IndexedDB。

**（3）视频背景与零 FFmpeg 的 GIF 管线**

- **不用 FFmpeg.wasm**。`video-frames.ts` 直接从真实 `<video>` 抓帧：优先 `requestVideoFrameCallback` 记录每帧媒体时间，最多 120 帧；不支持时退化为 seek 到 30fps 采样；处理 CORS taint 时依次尝试普通探测、`crossOrigin` 克隆、扩展 relay 拉 blob。`profileRectToSource` 把 1920 profile 坐标映射到视频像素，可只采展柜区域，减小计算量。
- `gif-encode.ts`：`gifuct-js` 解码 + `gifenc` 编码。`maxBytes=5MB`；调色板阶梯 `[colors, 256, 192, 128, 96, 64]`；可选 delta 帧（共享全局调色板，容差 120 的平方 RGB 距离，dispose=1）；可选 4×4 Bayer 抖动；帧流式处理、最多 120 帧；时间轴按 GIF 10ms 厘秒量化，避免和视频背景漂移。

**（4）上传助手**（`src/content/helper.ts`）

- 上传页 `steamcommunity.com/sharedfiles/edititem/*` 底部出现 Shadow DOM 卡片；按文件名识别展柜类型。
- 设置 `#image_width=1000`、`#image_height=1` 并移除其 id；Screenshot 追加 `file_type=5`；Workshop 设 `consumer_app_id=480, file_type=0, visibility=0`；Guide 设 `file_type=9`。
- 选 GIF 时在事件 capture 阶段读取字节把末尾 `0x3B` 改 `0x21`，以新 `File` 替换 `input.files`。
- **不自动提交**，用户仍需检查并点击 Steam 发布。

---

### 5. `P1ayer4312/steam-artwork-cropper`（无许可）——按上传图尺寸反推切分的另一种思路

- `src/artworkCropper.js`：
  ```text
  steamHeight   = floor(inputImage.height * 613 / inputImage.width)
  steamBigWidth = floor(inputImage.height * 508 / steamHeight)
  steamSmallWidth = floor(inputImage.height * 102 / steamHeight)
  ```
  再用 `testSize()` 按 DOM 实际高度迭代收敛：若 big 高度 > small，则 `steamBigWidth += 1`、`steamSmallWidth -= 1`，否则 `steamBigWidth -= 1`，直到相等；`leftOffset = inputImage.width - steamSmallWidth`。小图高度约 `round(((bigImg.height - m) * steamSmallWidth) / 102)`（`m=50`，小宽 <100 时 `m=40`），并逐像素检查右侧 `+N` 计数区，必要时在底部做透明洞。
- Workshop `src/workshopCropper.js`：预览 632px、图像 626px；`sliceWidth = round(123 * inputImage.width / 632)`；`gapWidth = round((inputImage.width - sliceWidth*5) / 4)`；第 1–5 片 x 偏移约 `0, -(slice+gap), -2(...), -3(...), -(inputImage.width - sliceWidth)`。
- GIF：`gifuct-js` 解码、`gif.js` 重新编码（`workers:2, quality:1`），有 PNG/APNG 尾字节与 GIF `0x21` 处理；无 gifsicle。许可未声明，仅可读思路，不能直接复制代码。

---

## 三、四个关键技术问题的横向结论

### A. 裁切坐标汇总（1920px 基准）

| 目标 | 画布/输出尺寸 | 背景起点 | 说明 |
|---|---|---|---|
| Avatar | 164×164 | `x=498, y=36` | `x = 960-462` |
| Featured | 630×H | `x=495, y=256` | `x = 960-465` |
| Artwork 双联 | 615×H（506+9+100） | 主 `x=495`，右 `x=1010`，`y=256` | 右图等于 `960+50`；部分实现用 8px 缝/614 宽，需实测 |
| Screenshot 双联 | 同 Artwork | `y≈301` | 比 Artwork 低约 45px，`file_type=5` |
| Workshop | 766×H（或 774） | `x=496, y=380`；5 片起点 `0,154,308,462,616` | 每片 150 宽、显示约 122、4px gap；底部补 100px 透明 |
| Guide | 612×H | `y=376`；4 片起点 `0,154,308,462` | 底部补 100px 透明；2MB 限制 |

**为什么是这些数**：Steam 资料页以 1920 背景为基准，976px 内容列居中 → 左边界 `(1920-976)/2=472`，加列内边距 12 → 484，首展柜作品图再右移 11px → 495；纵向 `202+22+16+16=256`（不同年份 Steam 改版 / 主题 / 非 1920 全宽背景会变）。因此**生产级工具应像 `Laz1do` 或 `222tihomir` 那样从真实页面动态读取几何，把 1920 常量仅作缺省回退**。

### B. 1:1 预览的三条技术路线

| 路线 | 代表项目 | 做法 | 保真度 | 主要缺陷 |
|---|---|---|---|---|
| 独立 mock 页面 | `sapic/sapic` | 976px 容器 + 背景图 + SVG `evenodd` 半透明遮罩 + `scale(75%)` | 中高近似 | 不读取真实 Steam DOM，页面改版/透明主题/插件皮肤会偏差 |
| 真实页面注入替换 | `ratott/profile-preview`、`mtmzorro/steam-design-tools` | content script 直接改 Steam 真实页面的 `backgroundImage` 或 `<video><source>`、替换展柜 `img` | 最高（就是真实页面） | 选择器脆弱；`ratott` 2023 年、`mtmzorro` 2023 年停更，且 `mtmzorro` 明确不支持动态视频背景；只适合本地/临时预览 |
| 真实页面读取 + 隔离层还原 | `222tihomir`（Shadow DOM + Canvas）、`Laz1do`（Playwright 实测校准） | `getComputedStyle`/`getBoundingClientRect` 读实际几何与缩放；Shadow DOM 隔离渲染或 Canvas 分层/透明挖空 | 最高且不破坏原页面 | 工程量大；需要 MV3 扩展或 Playwright；Steam DOM 变化需维护 |

### C. 动态背景（WebM/MP4）与 GIF 切片/压缩

- **Steam 原生动态背景**是 WebM（通常伴随 MP4 回退），通过点数商店/社区市场获得；开源工具做的是把用户自有视频或动态背景转成能上传到展示柜的 GIF/MP4，而不是上传自定义个人资料背景。
- **WebM/MP4 → GIF 的两种工程路线**：
  1. **前端 FFmpeg.wasm**：`sapic/sapic` 是唯一主代表。优点是纯静态部署、隐私本地；缺点是 core 约 42MB、单线程、移动端慢、长视频易 OOM，且无 gifsicle 级优化，GIF 质量/体积控制弱。
  2. **后端/桌面原生 FFmpeg + gifsicle**：`Laz1do`、`bbfox0703`、`ACF137`、`Ry1ex`。用 `palettegen/paletteuse` 两遍法 + 调色板阶梯 + gifsicle lossy 二分 + 降 FPS，是稳定压到 5MB 的成熟方案；也可用 `Magick.NET`。
  3. **纯浏览器抓帧 + gifenc**：`222tihomir`、`ve1lchen`、`steamcanvas`、`P1ayer4312`。`gifuct-js` 解码、`gifenc/gif.js` 编码，无需 FFmpeg，适合轻量 GIF 与短视频帧合成（`222tihomir` 限制最多 120 帧、30fps 采样、5MB 阶梯调色板 + delta 帧）。
- **GIF 尾字节 `0x3B → 0x21`**：这是社区经验性 hack——GIF 标准尾字节为 `0x3B`，部分工具在切分/上传前改为 `0x21`（`!`），据称可让 Steam 按原样保留 GIF 而不触发缩小/重编码。它出现在 `bbfox0703`（切片后写入）、`222tihomir`（上传助手里替换 `input.files`）、`dumbapplee/steamcanvas`（仅 Workshop ZIP 导出时应用）、`ACF137`、`Ry1ex` 中；`sapic/sapic` **没有**做这一步。没有任何 Valve 官方文档保证该行为，Steam 更新后可能失效，须作为可降级的兼容层而非核心依赖。
- **动态 GIF 尺寸绕过**：多个上传器在上传页把 `image_width=1000, image_height=1`，使 Steam 不按普通静态图比例缩放长图/竖条。同样是依赖前端页面的非官方手段。

### D. 现成的一键上传方案盘点

| 方案 | 形态 | 许可 | 自动化做到哪一步 | 可靠性与风险 |
|---|---|---|---|---|
| `sapic/Steam-Design-Extension` | Chrome MV2 content script | 未声明 | 批量选文件、填标题、勾条款，经隐藏 iframe 提交 Steam 上传表单；读 iframe 中的作品 ID；不自动装柜、不点最终发布 | 依赖已登录浏览器；MV2 在 2026 年现代 Chrome 已默认停用，需自行迁移 MV3；代码不可直接复用 |
| `222tihomir/Steam-Profile-Designer` | Chrome MV3 helper | MIT | 上传页自动填 `image_width/height/file_type/consumer_app_id`、按文件名识别展柜、GIF 改尾字节；不自动提交 | 最合规、最安全的“上传页助手”；仍需用户确认发布 |
| `Laz1do/steam-showcase-studio` | Python Playwright + `steam_auto_upload.user.js` | MIT | 持久化 Edge 登录态，自动上传作品、自动装柜、自动创建指南并收藏 | 功能最全但自动化最激进；有账号风控/Steam 反自动化/页面改版风险；`wg_hmac` 可能拦旧式控制台技巧 |
| `Dxrmy/steam-long-artwork-uploader` | Python `requests` 脚本 | MIT | 直接 `GET edititem/767/3/` 抓 action 与隐藏字段，`POST` 文件 + `image_width=1000, image_height=1, file_type=5`（截图）；302 Location 含 `filedetails` 即成功；不自动装柜 | 需用户手工复制 `sessionid` 与 `steamLoginSecure` cookie；无 OAuth/令牌刷新；cookie 等同会话凭据，泄露风险高，不建议服务端保存 |
| `ZZZ-Phaethon-666/steam-showcase-uploader` | Chrome/Edge MV3 | MIT | 借已登录网页聊天页面的内部协议上传 Workshop 展柜物品；建议 126×354、5 格/行 | 非公开内部协议，随时失效，账号风险；只适合作为协议研究样本 |
| `ACF137` / `Ry1ex` | 桌面工具 | Apache-2.0 / GPL-3.0 | 仅生成文件，再由用户按 README 手动上传 | 上传教程依赖旧式页面参数/控制台操作，可能被 `wg_hmac` 或改版影响 |
| `bbfox0703/SteamGifCropper` | WinForms | MIT | 仅本地切片压缩 | 无上传功能 |

**结论**：目前不存在 Valve 官方公开的“上传展柜作品并自动装柜”API。GitHub 上的“一键上传”都建立在 **已登录浏览器页面 DOM / iframe / 持久化 Playwright profile / 用户手工提供 cookies / 未公开页面协议** 之上。没有可信的 OAuth 方案，也不应保存用户密码。

---

## 四、可直接复用 vs 需自研

### 可直接复用（许可宽松且源码质量足够）

- **裁切坐标与 Canvas 裁剪**：`sapic/sapic`（MIT）`src/utils/cropImage.ts` 与 `downloadZip` 坐标表可直接移植或派生（保留 MIT 版权声明）；注意统一 512 平铺判定。
- **切片规格、透明补边、尾字节与 gifsicle 体积搜索**：`bbfox0703/SteamGifCropper`（MIT）的 `(0,149)…` 切片表、`HeightExtension=100`、`0x3B↔0x21`、`GifSizeFitter` 二分法；或直接用 `Laz1do/steam-showcase-studio`（MIT）的 Python 实现。
- **综合工具二开**：`Laz1do/steam-showcase-studio`（MIT）最接近开箱即用的成品，适合作为本地 CLI/桌面工具基座；接受 Python + FFmpeg + gifsicle + 可选 Playwright 依赖，并评估自动上传风险。
- **浏览器端零 FFmpeg GIF/分层合成**：`222tihomir/Steam-Profile-Designer`（MIT）的 `render.ts`（`destination-out` 透明挖空）、`gif-encode.ts`（gifenc 阶梯压缩 ≤5MB）、`video-frames.ts`（`requestVideoFrameCallback` 抓帧）、`steam/page.ts`（真实几何读取）与 MV3 上传 helper，都是高质量参考。
- **Python 直传参考**：`Dxrmy/steam-long-artwork-uploader`（MIT），只建议作为一次性 CLI，要求用户当场输入 cookies，不做服务端存储。
- **其他可参考宽松许可项目**：`mtmzorro/steam-design-tools`（MIT，真实页背景替换，但 2023 停更且不支持动态视频）、`ACF137/SteamProfile`（Apache-2.0）。

### 不建议直接复用 / 需授权

- `sapic/Steam-Design-Extension`：无 LICENSE 文件，代码质量与思路可学，**不能直接复制**；且是 MV2。
- `sapic/avatarcropper`、`P1ayer4312/steam-artwork-cropper`、`ve1lchen/steam-cropper`、`ratott/profile-preview`：GitHub 未检测到许可，默认保留全部权利，只能阅读思路或联系作者获取授权。
- `dumbapplee/steamcanvas`：**AGPL-3.0**。可自用/内部工具；若修改后作为网络服务对外提供，需按 AGPL 向用户提供对应源码，闭源商用需避开或另行授权。
- `Ry1ex/SteamShowCase`：**GPL-3.0**，若把代码并入闭源产品有传染风险，建议仅参考算法或作为独立进程隔离。
- `ZZZ-Phaethon-666/steam-showcase-uploader`：虽 MIT，但依赖 Steam 聊天内部协议，不能作为稳定生产依赖。
- `Mateo-Costas/Steam-Workshop-Art-Maker`：非开源，仅可参考产品形态。

### 必须自研的部分

1. **跨平台一站式 Web/SaaS 产品**：Steam DOM、主题、`wg_hmac`、页面上传字段都会变；开源项目没有能长期免维护覆盖全部场景的成品。推荐双轨架构：**独立 Web 工作台（静态裁切 + 预览 + GIF 合成）为主，可选的 Chrome MV3 真实页校准/上传助手为辅**。
2. **真正 1:1 的预览**：纯 mock 无法保证像素一致；要么发射 MV3 content script 读取 `getComputedStyle`/`getBoundingClientRect` 并在 Shadow DOM + Canvas 中还原（`222tihomir` 路线），要么用 Playwright 实测校准（`Laz1do` 路线）。
3. **高分辨率视频/长 GIF 的稳定转码**：建议服务端或本地原生 **FFmpeg（两遍 palettegen/paletteuse）+ gifsicle**，配任务队列和 5MB/2MB 分级预算。除非产品核心卖点就是“纯浏览器零上传、隐私本地”，否则不要把主转码压在 42MB 单线程 FFmpeg.wasm 上；纯前端轻量场景可用 `gifenc + gifuct-js`（限帧数、阶梯调色板）。
4. **上传与发布**：最稳妥的是 **MV3 上传页助手 + 用户手动确认发布**（参考 `222tihomir`，MIT）；若要做自动化，用用户自有的持久化浏览器上下文（Playwright）并在最终发布前保留人工确认；不建议收集/保存用户 Steam 密码或长期保存 `steamLoginSecure` cookie，也不要承诺无人值守绕过 Steam 风控。旧式 F12 控制台 / `wg_hmac` 绕过技巧已可能失效，不应依赖。
5. **透明主题、AI 抠图、视差/景深**属于差异化功能，不是基础设施；可借鉴 `Laz1do`（MIT）的可选 ONNX 抠图，但会显著增加安装体积与模型分发复杂度，建议后置。
6. **版权与合规**：Steam 背景图、头像、艺术作品可能涉及第三方版权；工具只应处理用户有权使用的素材。以上项目均为社区非官方项目，报告不构成对规避 Steam 风控或任何未授权上传行为的建议。

---

## 五、推荐组合（若现在起步做产品）

- **静态裁切核心**：借鉴 `sapic/sapic`（MIT）坐标 + `Laz1do` 的动态几何校准；1920 常量做缺省。
- **GIF/动态管线**：桌面/服务端用 `Laz1do`（MIT）或 `bbfox0703`（MIT）的 FFmpeg 两遍法 + gifsicle 二分；浏览器侧用 `222tihomir`（MIT）的 `gifenc` 方案做轻量备份。
- **预览**：主界面用高保真 mock（Canvas 分层 + 透明挖空）；进阶提供 MV3 扩展做真实 Steam 页面 1:1 叠加与上传页助手。
- **上传**：优先“MV3 助手 + 人工发布”；如必须自动装柜，评估 `Laz1do`（MIT）Playwright 路线并把账号风险明确告知用户。
- **许可底线**：可复制代码只取 MIT / Apache-2.0；AGPL-3.0（`steamcanvas`）与 GPL-3.0（`Ry1ex` 等）隔离使用或仅参考思路；无许可证项目一律不复制代码，仅作产品/算法研究。