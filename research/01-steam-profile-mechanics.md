# Steam 个人资料美化与展柜底层技术调研

> 快照日期：2026-12-21（Asia/Taipei）
>
> 证据分级：**[V]** Valve 官方文档；**[L]** 本次匿名访问公开页面、现行 CSS/JS 或公开 API 的直接观察；**[C]** 开源工具、社区指南逆向或实测结论。登录后的上传、购买、保存和风控响应未由本次调查实际 POST，涉及 2026-12-02 上传改动的结论来自多个独立现行项目的交叉证据，不应包装成 Valve 官方公告。

## 一、结论摘要

- 页面主布局仍围绕 **976px 内容总宽、630px 展柜宽、288px 右侧栏**组织；展柜导出尺寸要和页面容器尺寸分开看。
- 截至 2026-12，社区艺术作品单文件实际应按 **5 MiB = 5,242,880 字节**设计。旧资料中的 8 MB、10 MB 属于历史上限或旧提示文案，当前未发现 Valve 官方把上限重新提高到 8 MB 的说明。
- 2026-12-02 前后，Steam 上传表单加入服务端签名的条目类型约束：浏览器里修改 `file_type`、`consumer_app_id` 等字段已不能把普通作品伪装成创意工坊条目、截图或指南；普通 Artwork、Featured Artwork、长图元数据技巧和真正的 Guide 创建路径不受同等影响。
- 官方 Web API 只有读取能力，没有上传艺术作品、修改简介、安装展柜、更换头像/背景或购买点数的公开写接口。最稳妥的自动化路线仍是：**已登录同源页面中的官方 UI/表单 + 用户明确逐项授权**。
- 点数商店的透明游戏主题、动态背景、平铺背景都由 Valve 控制的页面样式和素材实现，不是玩家上传自定义 CSS。GIF 尾字节、100px 透明垫片、`image_width=1000&image_height=1` 等属于社区兼容技巧，没有官方兼容承诺。

---

## 二、页面布局与视觉层

### 1. 主要 CSS 尺寸

以下为 2026-12-21 匿名抓取当前 `profilev2.css` 及公开资料页的结果：

| 层 | 当前尺寸/规则 | 说明 |
|---|---:|---|
| `.profile_header_bg` | `min-height: 224px`，`background-position: center bottom` | 资料页头部背景区域 |
| `.profile_header_bg_texture` | `max-width: 976px` | 头部背景最大宽度 |
| `.profile_header` | 最大宽度 976px，内边距上 24px、左右 24px/12px | 头像、名字、等级、简介区域 |
| `.profile_header_content` | `grid-template-columns: auto 1fr 288px` | 第三列对应右侧栏占位 |
| `.profile_content` | 宽 952px，左右内边距各 12px | 加上内边距形成约 **976px** 主容器 |
| `.profile_leftcol` | 宽 652px | 展柜所在列；展柜图片通常最大 630px |
| `.profile_rightcol` | 宽 268px，四边内边距 10px | 总占位 **288px**，`rgba(0,0,0,.3)` 背景、`backdrop-filter: blur(20px)` |
| 左侧栏与右侧栏关系 | 内层宽 952px | 652px 左栏 + 12px 间隙 + 288px 右栏 = 952px |
| 展柜图片 | Featured 630px；Artwork/Screenshot 主图 506px、右图 100px | 展柜卡片内部有额外边距，不应拿 652px 当图片宽度 |

当前主图 DOM 直接写有 `style="max-width: 506px"`，右侧小格为 `max-width: 100px`；Featured Artwork 为 `max-width: 630px`。`.screenshot_showcase_primary` 的 CSS 盒宽是 508px（含边框空间），所以实际导出图应为 **506px**，不要按 508px 切图。

简介 `.profile_summary` 当前行高 18px、折叠高度 57px、`overflow:hidden`；`.noexpand` 高度 76px。长简介可点开模态框。简介字段通常只有较短长度，约 300 字符的说法长期存在，但 Valve 未把它作为稳定 API 规范公开；长篇排版应使用 Custom Info Box。

### 2. 背景、头像、头像框与迷你资料

| 素材 | 官方投稿/来源规格 | 页面显示与注意事项 |
|---|---|---|
| 静态资料背景 | **1920×1080 JPG，<350 KB** | 普通资料页按 1920px 基准居中；启用全宽模式、浏览器缩放或超宽屏时可能改变映射 |
| 动态资料背景 | **1920×1080 MP4/WebM，<4 MB**；预览 300×168 MP4/WebM，<1 MB | 当前 `.profile_animated_background > video` 按 1920 CSS px 居中，外层裁剪溢出；“Full Screen Background”会使位置和比例假设失效 |
| 平铺背景 | Winter Sale 2026 点数商店已有 “Tiled Profile Backgrounds”，例如 Frosty Blue、Vintage Pine、Navy Night、Lavender Snow，每件 1,000 点数 | 2026 社区测量“Pink Quilt”商店预览素材为 **512×512**，预览样式含 `background-size:25% auto`、`background-repeat:repeat`、`background-position:50% 50%`；该比例是否在所有资料页完全一致仍应现场测量 |
| 头像源素材 | 动态头像 **184×184 GIF，<2 MB**；静态头像 **184×184 JPG，<300 KB** | 当前资料页 `.playerAvatar.profile_header_size` 约为 **166×166 CSS px**，内层有约 2px 自动边距；Steam.Design 的 164×164 是裁切导出规格，184px 是投稿源规格，两者不矛盾 |
| 头像框 | 投稿素材 **224×224 APNG，<2 MB**；静态版 224×224 PNG | 当前框图层位于 `.playerAvatarAutoSizeInner` 内，`img` 常有约 `scale(1.22)`；Steam.Design 的单边裁切仍采用 164×164 |
| 迷你资料背景 | **640×570 JPG，<350 KB**，或 MP4/WebM，<4 MB | Hover 卡片是临时 DOM，每次悬停重建；背景通常从 `/miniprofile/<accountid>?origin=...` 加载，视频不一定带 poster |
| 头像页面实现 | `<picture>` + 多个 `<source>`/`srcset` | 只替换 `img.src` 可能什么都不变；用户脚本需覆写所有尺寸的 `<source>` 与 `srcset`，并限定在 `.profile_header` 内，避免替换评论区或别人头像 |

### 3. 1920×1080 背景的对齐坐标

Steam.Design 是第三方，不是官方坐标标准；但截至 2026-12 的现行前端仍与 Valve 当前页面尺寸基本吻合。对任意宽 `W` 的背景，设 `halfW = floor(W/2)`；在标准 **1920×1080** 下 `halfW = 960`：

| 导出对象 | 导出尺寸 | 1920px 背景下左上角 `(x,y)` | 对齐说明 |
|---|---:|---:|---|
| Featured Artwork | **630×2000**（推荐可视窗口） | `(495, 256)` | `x = halfW - 465`；高度不是固定 2000px 上限 |
| Artwork 主图 | **506×2000** | `(495, 256)` | `x = halfW - 465` |
| Artwork 右侧长条 | **100×2000** | `(1010, 256)` | `x = halfW + 50`，与主图之间可见间隔 **9px** |
| 头像/联动头像 | **164×164** | `(498, 36)` | `x = halfW - 462` |
| 512×512 平铺背景 | 视作平铺画布后裁切 | 随平铺相位变化 | Steam.Design 对 512×512 进入重复取样模式，虚拟画面扩展到可整除尺寸 |

关键限制：

- **9px 而不是旧资料常见的 8px**。旧模板、旧工具仍可能用 8px，若要求与 Steam.Design 当前产物无缝一致，以 **9px** 为准。
- `y=256` 只适用于当前样本中作为首排、完整头部和特定简介高度的展柜。不同游戏主题、多行简介、滚动位置和展柜顺序都会改变纵坐标。Laz1do 的现行实现已改为读取真实资料页 DOM，自动测量 `header_height`、`content_top_rel` 和各展柜位置。
- 浏览器缩放、125%/150% 系统缩放、`full_width_background`、非 1920 动态背景都会破坏静态坐标公式。自动化工具应模拟 **1920×1080、100% 缩放、关闭全宽背景**，或直接按实际 DOM 测量后反算裁切。
- 当前头像内边距和边框会产生 1–2px 视觉误差；追求像素级融图时，应把背景和头像放在同一浏览器截图中校准，而不是只看素材元数据。

### 4. Dying Light 2、透明主题与特殊个人资料

点数商店当前确有：

- **Dying Light 2 Stay Human Profile**，类型标注为 Game Profile/Special Profile，**10,000 点数**，appid `534380`，reward/defid `198096`；
- 同主题还单列动态头像、头像框、迷你资料背景和资料背景，价格从 2,000–3,000 点数不等；
- 公开存档中该 bundle 的 `profile_theme_id` 为 `GameProfile`，商品类型体系为 class `8`，并包含多个子 defid。

社区的 DOM 实测显示存在至少三种主题机制：

1. 内置主题：`<Name>Theme`；
2. 游戏资料主题：`GameProfile_<appid>_<item>_Theme`，资料页可见 `GameProfile_534380_54_Theme`；
3. Special Profile 包：仅使用裸类名 `GameProfileTheme`，具体游戏信息不一定出现在类名里。

透明效果主要来自：

- `body` 主题类切换；
- `--gradient-right`、`--gradient-left`、`--gradient-background`、`--gradient-background-right`、`--gradient-background-left` 等变量被设为 `rgba(255,255,255,0)`；
- `--color-showcase-header`、`--gradient-showcase-header-left` 等展柜标题蒙层变透明；
- 按钮、文字颜色变量另行覆盖。

因此，Dying Light 2 一类“透明资料”并不是玩家获准写 CSS，也不是页面布局被撤掉。它只是 Valve 用主题类替换了若干渐变和背景变量；976/630 等布局约束仍在，右侧栏的暗色半透明与 `blur(20px)` 也通常仍在。第三方工具模仿他人主题时，本质上是本地替换这些 `body` 类和变量，对访问者自己的浏览器生效，不会改变服务器上的访客视图。

Winter Sale 2026 页面当前还展示 Frosty Friends、Snow Much Fun 等 Game Profile（各 5,000 点数）以及平铺背景。季节主题会随活动页变化，不应把某一年的具体商品名和价格硬编码为长期接口。

---

## 三、核心展柜规格

> Steam 没有公开一份完整的“个人资料展柜像素规范”。以下宽度来自现行页面 CSS/DOM 与多个 2026 年仍维护的工具交叉核验，属于稳定的实现事实，而非 Valve 承诺的公开 API。

| 展柜 | 上传/填充规格 | 显示与兼容说明 |
|---|---|---|
| **Featured Artwork Showcase** | 单图 **630px 宽**；高度随原始比例；单文件 ≤5 MiB | 当前没有可靠公开的固定像素高度上限。Steam.Design 默认裁到 630×2000，这是方便对齐的推荐视窗，不是平台硬限制。长图、动图均由 5 MiB、解码尺寸和渲染性能约束 |
| **Artwork Showcase** | 主图 **506px 宽** + 右侧 **100px 宽**，间距 **9px**；两侧设计稿应等高；每张 ≤5 MiB | 总外接可视宽约 `506+9+100=615px`。当前官网编辑器的右侧栏可以显示多个独立缩略项；无缝竖条是社区用右侧槽位重复/拼接得到的玩法，不是单独的 100px 上传控件 |
| **Screenshot Showcase** | 几何规格与 Artwork 相同：主图 **506px** + 右侧小格 **100px**，视觉间距约 9px；当前样本实际显示 3 个右侧小截图 | 官方 UI 的右侧栏本来就是截图画廊式排列；2026-12 后旧的 `file_type=5` 伪装失效，GIF 截图展柜不再是稳定的网页端上传玩法。静态截图可走桌面客户端截图库，动画图建议转成等高 Artwork Showcase |
| **Workshop Showcase** | 社区现行主方案为 **5 格**；每片源文件宽 **150px**，缝隙 **4px**，总画布 `5×150 + 4×4 = 766px`；每张 ≤5 MiB | 当前展示 CSS 给每个 multi-item 槽约 `max-width:20%`、`margin:2px`，所以 630px 行中每张图片实际约显示 **122px**，加上外边距仍占 630px。浏览器会把 150px 源图缩到约 122px。另一个 774px、6px 缝的模板仍被部分工具兼容，但较旧，不应视作唯一标准 |
| **Workshop 方格变体** | 5 张 **150×150** | 部分工具将它作为方形拼接模板；和 5 格 766px 条幅不是同一导出模式 |
| **My Guides Showcase** | 社区工具按 **4 格**、每片宽 150px、缝 4px，总宽 `612px`；当前 Steam Guide 封面图单张硬限约 **2 MiB（2,097,152 字节）** | 需真实创建 Steam Guide，并在 My Guides Showcase（现行类型 ID 16）中选入。旧 `file_type=9` 伪装已被签名机制归为普通 Artwork；现行工具改走官方 Guide 创建页 `/sharedfiles/editguide/?appid=753` |
| **Custom Info Box** | 纯标题 + 文本，无独立图片上传尺寸 | 展示在展柜左列，通常占满可用展柜宽；可包含 Steam BBCode、框线/方块字符和自己已拥有的表情。长文本会出现滚动条；社区常用约 **8,000 字符**经验值，但 Valve 没有公开精确字符上限 |

### 长图与透明融图的实际含义

- **长图**：Featured Artwork 可直接显示高图；Artwork 通过历史元数据技巧保持高图比例。图片仍会按 630/506px 等显示宽缩放，所以“长图无限高”只是视觉裁切宽固定，不是没有高度成本。
- **透明融图**：静态用带 Alpha 的 PNG，动画用支持 1-bit 透明的 GIF。透明区域会露出后面的资料页背景或主题渐变。当前动态背景仍会播放，因此 GIF 半透明边缘与动态 WebM/MP4 背景之间会出现闪烁、调色不一致或模糊边界；社区通常再做背景模糊、压暗或循环同步来掩盖接缝。
- GIF 只有索引透明或 1-bit Alpha，没有 PNG 那种平滑半透明渐变。边缘抗锯齿透明像素会在不同背景下出现色边，所以应尽量让切图边缘落在纯色或与背景完全一致的像素上。

---

## 四、长图、动图与上传机制

### 1. 2026-12-02 上传类型签名变化

三个相互独立的现行来源——Showcase Maker、ScriptCat“Steam 展柜上传器”、`Laz1do/steam-showcase-studio` v1.0.13+——给出的结论一致：

- 上传页在服务器生成页面时，已经对条目类型等信息做 `wg_hmac` 类签名；
- 在浏览器控制台修改隐藏字段，只会改本地 DOM；服务端按预先签名的类型接收；
- 旧 `file_type=0`、`consumer_app_id=480` 上传的文件现在被存成 **普通 Artwork**，无法在 Workshop Showcase 中找到；
- 旧 `file_type=5` 的截图伪装同样被归成普通 Artwork；
- 旧 `file_type=9` 的 Guide 伪装被归成 Artwork，必须走真实的 Guide 创建流程；
- **普通 Artwork、Featured Artwork 的原生上传没有消失**，长图元数据技巧在这些正常作品路径上仍有现行工具使用；
- 普通 Artwork/Featured 仍以 `https://steamcommunity.com/sharedfiles/edititem/767/3/` 为入口；这不是“整个上传页报废”，而是“不能再用它改条目类型”。

历史字段与旧值如下，仅用于解释旧工具和判断兼容性：

| 字段 | 历史用法 |
|---|---|
| `image_width` / `#image_width` | 长图技巧设为 `1000` |
| `image_height` / `#image_height` | 长图技巧设为 `1` |
| `consumer_app_id` | Workshop 旧伪装值 `480`；Guide 相关工具使用 `753` 等真实 appid |
| `file_type` | `0` = 旧 Workshop 伪装；`5` = 旧 Screenshot 伪装；`9` = 旧 Guide 伪装 |
| `visibility` | `0` 通常代表公开 |
| 页面路径 | `/sharedfiles/edititem/767/3/` |

旧版长图控制台的核心就是同时改尺寸字段；现行工具对普通 Artwork 仍采用相同语义：

```js
image_width = 1000;
image_height = 1;
```

这里的 `1000×1` 是上传表单向服务端报告的缩略图/元数据尺寸，不是最终长图真的只有 1px 高。真实文件像素不变，服务端因此不会按过高尺寸裁切或生成异常预览。它是未公开表单行为，Steam 改版后可能被修正。

2026-12 后的安全边界因此变成：

- **Artwork / Featured**：可在已登录的原生上传页提交真正的普通艺术作品；
- **Workshop**：理想路线是发布真实创意工坊物品后在展柜中选择；装饰性五格全景已不能通过旧网页字段实现；
- **Screenshot**：官方可靠路线是 Steam 桌面客户端截图上传/截图库；静态 PNG/JPG 可以由工具导入本地截图库，再走客户端上传，这属于本地客户端改造，不是 Web API；
- **My Guides**：通过真实 Guide 创建页和 Guide 编辑器；
- **Custom Info Box**：在 Showcase Manager 中保存文本，不涉及作品上传。

ScriptCat 一类工具目前通过 Steam Chat/客户端内部连接发送 `Cloud.BeginHTTPUpload#1 → PUT → Cloud.CommitHTTPUpload#1`，创意工坊使用内部 `7311` 发布消息，截图使用 `ClientUCMAddScreenshot`。这说明“工具为何仍能上传”，但这些是未公开的客户端协议，不是 Web API，也不应被描述为官方安全接口。

### 2. 文件大小：5 MiB，而不是“最新 8 MB”

- 当前有效预算：**5 MiB = 5,242,880 字节**，不是十进制 5,000,000 字节。
- 新指南和 2026-12 仍在更新的工具均以 5 MiB 为单文件硬限，工程上常把目标压到 **4.8–4.9 MiB** 留余量。
- 早期资料中曾出现 8 MB，甚至更早的 10 MB；也有 Steam 表单错误提示用了旧的“8 MB”文案而服务端实际按 5 MiB 拒绝的情况。
- 截至本次公开检索，**未发现 Valve 官方公告把 Artwork/Workshop 上限恢复到 8 MB**。若工具链发现自己的文件超过 5,242,880 字节，应按超限处理。
- Guide 封面是单独规则：单张约 **2 MiB = 2,097,152 字节**。不要拿 5 MiB 预算制作 Guide 四格封面。

### 3. 文件格式与 APNG

- 社区艺术作品表单长期接受 **GIF、PNG、JPG/JPEG**。
- 用户艺术作品上传不接受 MP4/WebM；动态资料背景、动态迷你资料属于点数商店作者素材体系，不能混为同一条上传规则。
- 静态图优先用 PNG-24/PNG-32 保留透明；不需要透明时用压缩 JPEG 或调色板 PNG 控制体积。
- 用户作品动图的最稳定路线是 **GIF**。
- **APNG 要分场景**：
  - Valve Points Shop 作者文档明确允许 APNG 用于动态头像框（224×224，<2 MB）和动态贴纸（150×150，<300 KB）；
  - 这不等于社区 Artwork 上传表单保证保留 APNG 动画。社区工具常见做法是把本地 APNG 当多帧素材解码，再导出 GIF；
  - 如果确实提交 `.png` 文件，应确认容器标准、后缀为 `.png`，且最终在资料页实际播放。仅靠 FPS 或文件大小不能证明 APNG 会通过 Steam 的图片管线和压缩器。
- 透明 GIF 的调色板优化、抖动和边缘去锯齿比静态 PNG 更敏感；应实际在深色、浅色和动态背景上各检查一次。

### 4. GIF 尾字节 `0x3B → 0x21`

GIF 标准文件尾是单字节 Trailer `0x3B`。历史上 Steam 对尾字节非常敏感，社区工具会：

1. 正常编码完整 GIF；
2. 把文件最后一个字节从 `0x3B` 改成 `0x21`（Extension Introducer）；
3. 再上传，以降低 Steam 重新缩放、裁切、补黑边或把动图压成静态预览的概率。

这只是对解析器容错行为的利用，不是 GIF 规范允许的“增强格式”。若要再用 Photoshop、After Effects、ImageMagick 等软件编辑已修补文件，通常要先改回 `0x3B`；否则软件可能报损坏或截断。Steam 改解析器或解码器升级后，该技巧随时可能失效。

### 5. 创意工坊 100px 透明垫片与高度回写

现行社区工具针对五格创意工坊长图采用另一套兼容技巧：

- 每片在底部额外编码 **100px 透明画布**，为 Steam 的方形裁切或底部黑条留出缓冲；
- GIF Header 偏移 0–5 是 `GIF89a`；
- 偏移 6–7 是 Logical Screen Width，小端 `uint16`；
- 偏移 8–9 是 Logical Screen Height，小端 `uint16`；
- 工具编码后把第 8–9 字节改回原始逻辑高度 `H`，让浏览器只显示原来的 `H`，同时让安全缓冲留在文件帧数据里；
- 最后再把 `0x3B` 改成 `0x21`。

该技巧实际由 `Laz1do` 等 2026 年现行工具使用，但并非 Valve 公开规范。若使用其他严格 GIF 解码器验证，可能出现逻辑屏和帧数据范围不一致的警告；浏览器和 Steam 当前容忍不代表永久兼容。

### 6. 帧时序与动态背景同步

- GIF 帧延迟在 Graphic Control Extension 中以 centisecond 存储，最小单位是 **1cs = 10ms**，无法精确表示 30fps 的 33.333ms。
- 直接按固定帧数导出，几秒后就会积累明显相位差。现行工具会读取动态背景总循环时长 `T`，再把总厘秒数按 Bresenham 方式分配到各帧，使 GIF 总时长尽量等于背景。
- 浏览器还会对极小帧延迟作下限钳制、后台标签页可能冻结视频而 GIF 继续、设备负载也会改变播放节奏。因此只能做到“总循环时长匹配”，不能保证每个瞬间都同步。
- 静态或半透明展柜可以通过柔和背景、模糊玻璃、暗角掩盖轻微差异，不必盲目追求每帧绝对帧锁定。

### 7. 隐形标题与介绍栏文本

- 上传表单前端的 `trim()` 会删除普通空格。历史上脚本覆盖 `v_trim` 并用非空制表符/换行制作“空白标题”；当前社区指南更常用不可见字符，例如 `U+E0021`（`󠀡`，Tags 区字符），也有 `U+200B`、`U+FEFF` 等方案。
- 这些字符可能被 Steam 更新后的 Unicode 清理、浏览器或字体规范化处理；它们属于前端绕过，不是 API 参数。
- 个人简介 Supporting 格式属于 Steam BBCode 子集。Custom Info Box 当前可用或常见的标签包括 `[h1]`/`[h2]`/`[h3]`、`[b]`、`[i]`、`[u]`、`[strike]`、`[spoiler]`、`[hr]`、`[url]`、列表、引用和代码块等；`[h1]` 在当前主题下呈蓝色标题。
- Steam 未提供 `[color=#RRGGBB]` 那样可靠的通用任意文字颜色；所谓蓝色“VAC 封禁”文字通常靠 `[h1]`、链接色、主题颜色、空格/制表符、Unicode 框线字符和方块字符拼出类似告警条的视觉效果。
- 这只是普通简介或 Custom Info Box 文本，**不会改变真实封禁状态**。真正的 VAC、游戏封禁、社区封禁来自 Steam 服务端；`ISteamUser/GetPlayerBans/v1`、资料页强制安全状态和游戏内提示都不会被简介文本影响。把伪造告警伪装成 Valve 官方通知可能触及冒充、误导或骚扰边界，不应在正常产品中使用。

### 8. 徽章、等级与展柜槽位

现行社区资料和资料页经验：

- Steam 等级 **10** 解锁第 1 个展柜槽；
- 之后每增加 10 级增加 1 个：Level 20 = 2 个，Level 50 = 5 个；可概括为 `floor(level / 10)`，但这是当前观察到的规则，不是 Web API 保证；
- 大部分 XP 来自制作徽章；等级 1–10 每级约 100 XP，11–20 每级约 200 XP，每跨过 10 级增加 100 XP 门槛；
- 徽章本身只是 XP 与可展示物品来源，不能绕过等级直接当作展柜槽位；
- 空展柜槽不会在公开资料上显示占位；
- 临近展柜编辑器会提示部分 Showcase 可在 Points Shop 购买或升级。当前匿名商店配置快照含 `points_cost: 6000`、`upgrade_points_cost: 3000`、`max_slots_per_type: 1`、`max_upgradable_level: 3` 等字段，但适用于哪些具体展示类型会随商品更新，应读取当前商店页而非硬编码。

---

## 五、官方 Web API 与网页协议边界

### 1. 官方 Web API 能读什么

| 接口 | 可读内容 | 不能做 |
|---|---|---|
| `ISteamUser/GetPlayerSummaries/v2` | 昵称、头像各尺寸 URL、`avatarfull`（通常 184×184）、公开状态、`personaname`、`profileurl`、部分公开资料字段；一次最多 100 个 SteamID | 不返回自定义头像框、个人资料主题、展柜布局或简介 HTML，也不能改资料 |
| `ISteamUser/GetPlayerBans/v1` | VAC、社区、游戏封禁等真实状态 | 不能写入或修改封禁状态 |
| `ISteamUser/ResolveVanityURL/v1` | 自定义 ID 解析为 SteamID | 不提供资料写入 |
| `ISteamUser/GetFriendList/v1` 等 | 公开好友关系、群组关系 | 私有时返回权限错误 |
| `IPlayerService/GetSteamLevel/v1` | 等级 | 不能设置等级或增加 XP |
| `IPlayerService/GetBadges/v1`、`GetCommunityBadgeProgress/v1` | 徽章、XP、进度等 | 不能制作徽章或装备展柜 |
| `IPlayerService/GetOwnedGames/v1`、`GetRecentlyPlayedGames/v1` | 拥有/最近游玩游戏 | 不能改游戏或展柜内容 |
| `ISteamRemoteStorage/GetPublishedFileDetails/v1`、`GetCollectionDetails/v1`、`GetUGCFileDetails/v1` | 公开 UGC 标题、描述、作者、appid、文件/预览 URL、文件大小、可见性、时间戳等 | 不能创建、发布或删除 UGC |

实时核对入口是：

`https://api.steampowered.com/ISteamWebAPIUtil/GetSupportedAPIList/v1/?format=json`

截至 2026-12-21，该官方列表和文档中没有以下能力：

- 上传或替换个人头像、头像框、资料背景、迷你资料背景；
- 新建/替换 Artwork、Featured、Workshop、Screenshot、Guide Showcase；
- 保存简介、昵称、位置、隐私设置；
- 购买 Points Shop 商品、消耗点数、装备背景/主题/头像框；
- 向 Showcase Manager 写入 `rgShowcaseConfig`。

一些社区抓包能看到 `PlayerService.GetProfileCustomization`、`GetFriendsList`、`GetBadges` 等 Steam 内部 protobuf 服务，或第三方站点 `steamapi.xpaw.me` 列出的扩展接口；它们不属于 Valve 官方公开 Web API，且同样没有合理的写入授权路径。官方 Web API key 也不能替代浏览器登录态的 CSRF/session 校验。

### 2. 浏览器扩展/用户脚本可用的同源网页动作

如果目标是“在用户浏览器里、已经在 Steam 登录页面上自动化”，应把它理解为**操作官方网页会话**，而不是调用公开 API。

| 动作 | 当前可用的官方入口 | 协议/边界 |
|---|---|---|
| 保存简介、昵称、真实姓名、链接等 | 先 GET `/profiles/<steamid64>/edit/info`，再 `POST /profiles/<steamid64>/edit` | `node-steamcommunity` 现行维护的实现使用 `application/x-www-form-urlencoded`：`sessionID`、`type=profileSave`、`json=1`、`personaName`、`real_name`、`summary`、`country`、`state`、`city`、`customURL` 和空链接字段。必须提交当前表单所有值，避免只发 `summary` 把其他字段清空。该端点是网页内部端点，不是 Web API |
| 上传普通作品/Featured 素材 | 官方提交页 `https://steamcommunity.com/sharedfiles/edititem/767/3/` | 用户本人勾选原创声明；表单必须使用页面当前 `sessionid` 和 multipart 字段；不要伪造 `wg_hmac` 或旧类型字段 |
| 创建真实 Steam Guide | `https://steamcommunity.com/sharedfiles/editguide/?appid=753` | 当前第三方工具接着调用 `POST /sharedfiles/setguidesubsection`，字段 `sessionid,id,title,description`；随后公开、收藏并在 Showcase Manager 选入。不要继续用旧 `edititem/767/3/?file_type=9` 路径 |
| 选择/安装展柜 | 官方资料页 Showcase Manager | 没有确认的独立公开“装柜 API”；最稳妥是用扩展驱动官方按钮、选择已上传的作品并等待保存成功。页面内部 `rgShowcaseConfig` 只是前端状态，不应直接当持久化协议 |
| 静态截图 | Steam 桌面客户端截图上传器 | 官方 Web 表单当前不再可靠支持伪造 Screenshot 类型。工具导入本地截图库属于桌面客户端路径，不是同源网页 API |
| 创意工坊/动态截图 | 官方客户端正常发布，或第三方扩展的未公开 CM 通道 | 后者依赖 Steam 客户端聊天/云存储内部消息，版本一变就可能失效，不应列作“安全可调用接口” |

低风险实现约束：

- 在 `steamcommunity.com` 内容脚本中使用同源 `fetch(..., { credentials: "same-origin" })`，浏览器自动携带 HttpOnly Cookie；
- 页面可见的 `g_sessionID`/表单 `sessionid` 只随当前站点的官方请求发送，绝不能上传到第三方服务器；
- 不申请 `cookies` 权限、不复制 `steamLoginSecure`、不导出浏览器配置目录或 Edge/Chrome profile；
- 不调用 `chrome.cookies`、不从浏览器复制 access token 给后端；
- 通过官方文件选择控件和 `FormData` 上传，不手工拼 multipart boundary 或签名；
- 截图、保存前检查 `json.success`/当前页面 DOM 的成功态，不能只看 HTTP 200。

### 3. 不能推荐为“安全 API”的路线

ScriptCat/Laz1do 等工具展示的是 Steam 客户端内部协议，而非 Valve 提供的公共接口。它们能上传五格 Workshop 或截图，是因为调用了 Steam Chat/客户端 CM 的连接、内部消息号或桌面截图库；风险包括：

- Steam 客户端更新即可破坏协议，属于无兼容性承诺的逆向实现；
- 可能触发自动化、速率限制或异常客户端行为风控；
- 与浏览器同源表单相比需要更大权限，第三方服务若参与代理 Cookie 或连接信息，会放大凭据泄露风险；
- 即使上传成功，仍要回官方 Showcase Manager 手动选取，**Steam 当前没有公开的“上传后自动装柜”API**；
- 不会绕开原创声明、支付、点数余额、Steam Guard 或人机验证；遇到验证时应停下让账号本人操作。

平台未公布精确上传速率上限。工程上应串行上传、等待每个 `publishedfileid` 返回后再开始下一个；遇到 HTTP 429、`x-eresult=25/84`、验证码或登录重定向，应指数退避并交给用户处理，不能并发重试或自动重复发布。作品发布通常没有幂等键，网络超时后应先查看账号中是否已经生成条目，避免重复扣上传次数或留下多个条目。

---

## 六、可落地的制作与自动化建议

### 静态/动态作品制作

1. 以 **1920×1080** 背景为基准制作总稿；默认只保留非全宽、100% 浏览器缩放。
2. 按目标展柜导出：Featured 630px；Artwork/Screenshot 506+100px；Workshop 5×150px、4px 缝；Guide 4×150px、4px 缝。
3. 需要透明融图时另存 PNG/GIF 透明层，不要把背景直接烘焙进动图；会实时播放背景时，要联合预览静态层和动态层。
4. 长图按 **630×2000** 或现场裁切高度设计；把它当作画布窗口，而非 Steam 写死的 2000px 高度上限。
5. 动图优先 GIF，目标体积压到 **4.7–4.9 MiB** 以下；检查帧数、总延迟、透明色、抖动和循环首尾。
6. 需要与动态背景循环同步时，先把循环时长量到 10ms 精度，再用不等帧延迟分配；不要假设固定 30fps。
7. 只有在实测确有裁切/黑边时才使用社区 `0x3B→0x21` 或 100px 透明垫片；保留未修补母版，以便后续再编辑。

### 上传与装配

1. 普通作品与 Featured：走官方 Artwork 上传页；主题作品先在 Showcase Manager 选择对应展柜类型，再挑选已上传条目。
2. 不建议在 2026-12 后继续依赖控制台改 `file_type=0/5/9`；它只会产生普通 Artwork。
3. Workshop/Screenshot 装饰全景若必须自动上传，只能接受第三方未公开通道的兼容风险，或退回到真实 Workshop 发布和桌面客户端截图原生流程。
4. 保存文字类美化时使用 Showcase Manager/Custom Info Box；不要企图注入 CSS、JavaScript 或伪造真实封禁状态。
5. 自动化扩展只做用户已授权的同源表单提交和 UI 点击；保持最小权限，不接触密码、Cookie 导出和支付确认。
6. 上传后核对：在未登录或无痕窗口检查资料页、确认动画播放、尺寸比例、循环同步和他人可见性；如使用 Web API，仅用它回读公开元数据与封禁状态作为校验。

### 主要不确定性

- Valve 没有发布完整展柜 CSS 规范；本文像素值来自当前 CSS、Steam.Design 和多个开源工具的交叉验证。
- 匿名访问无法取得 Steam 登录后的最终表单 HTML，因此 `type=profileSave` 等网页内部端点应在上线前用当前页面 DevTools 再核对一次。
- 五格 Workshop 的 766/774 和图片显示约 122px 是现行实现与社区工具兼容规格，不是 Valve 公开承诺。
- 平铺背景当前只对点数商店预览完成 DOM 级确认；不同资料页上的真实平铺相位和大小仍应由工具动态测量。
- APNG 在 Points Shop 作者素材中是官方格式，但社区 Artwork 表单是否原样保留 APNG 动画尚无足够公开稳定证据，生产上优先 GIF。

---

## 参考来源

1. Steam 公开资料样本：https://steamcommunity.com/profiles/76561198255979975?l=english
2. 当前 Profile CSS：https://community.fastly.steamstatic.com/public/css/skin_1/profilev2.css?v=kaPAkCcLPjW5&l=english&_cdn=fastly
3. Valve Points Shop Item Creation 文档（头像、头像框、背景、迷你资料、贴纸规格）：https://partner.steamgames.com/doc/marketing/pointsshopitems?l=english
4. Steam.Design：https://steam.design/
5. Steam.Design 当前前端包：https://steam.design/assets/index-C6EQE6Ml.js
6. Dying Light 2 Special Profile 当前商品页：https://store.steampowered.com/points/shop/app/534380/reward/198096
7. Points Shop 公开资料预览：https://store.steampowered.com/points/profile/76561198285471745/?l=english
8. Winter Sale 2026 Points Shop 页面：https://store.steampowered.com/points/shop/reward/80381
9. Winter Sale 2026：https://store.steampowered.com/sale/wintersale2026
10. `try-on-for-steam-profiles` 主题与 DOM 实测笔记：https://github.com/brunosuzano/try-on-for-steam-profiles/blob/main/docs/steam-dom-notes.md
11. `steam-profile-studio` 点数物品 JSON 与主题样本：https://github.com/ronincampbell/steam-profile-studio
12. Showcase Maker：2026-12-02 上传变化说明：https://showcasemaker.com/en/guides/steam-workshop-upload-not-working
13. Showcase Maker：展柜宽度与 5 MiB 规则：https://showcasemaker.com/en/guides/steam-showcase-sizes
14. Showcase Maker：Featured GIF 指南：https://showcasemaker.com/en/guides/steam-featured-artwork-gif
15. Showcase Maker：Custom Info Box 格式与约 8,000 字符说明：https://showcasemaker.com/en/guides/steam-custom-info-box
16. Showcase Maker：等级与展柜槽位：https://showcasemaker.com/en/guides/steam-more-showcases
17. `Laz1do/steam-showcase-studio`：https://github.com/Laz1do/steam-showcase-studio
18. `Laz1do` 规格与上传参考：https://github.com/Laz1do/steam-showcase-studio/blob/main/references/steam-specs-and-upload.md
19. `Laz1do` 2026-12 变更记录：https://github.com/Laz1do/steam-showcase-studio/blob/main/CHANGELOG.md
20. `bbfox0703/SteamGifCropper`：https://github.com/bbfox0703/SteamGifCropper
21. ScriptCat Steam 展柜上传器（内部 CM 路径说明）：https://scriptcat.org/zh-CN/script-show-page/9602
22. `DoctorMcKay/node-steamcommunity` 资料保存实现：https://github.com/DoctorMcKay/node-steamcommunity/blob/master/components/profile.js
23. 官方 Artwork 提交入口：https://steamcommunity.com/sharedfiles/edititem/767/3/
24. 官方 Guide 创建入口：https://steamcommunity.com/sharedfiles/editguide/?appid=753
25. Valve `ISteamUser` Web API 文档：https://partner.steamgames.com/doc/webapi/ISteamUser
26. Valve `IPlayerService` Web API 文档：https://partner.steamgames.com/doc/webapi/IPlayerService
27. Valve `ISteamRemoteStorage` Web API 文档：https://partner.steamgames.com/doc/webapi/ISteamRemoteStorage
28. 官方 Web API 实时支持列表：https://api.steampowered.com/ISteamWebAPIUtil/GetSupportedAPIList/v1/?format=json
29. 第三方 Steam Web API 索引（非官方）：https://steamapi.xpaw.me/