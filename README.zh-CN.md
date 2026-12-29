# x-plugin

[English](README.md) · [简体中文](README.zh-CN.md)

一个轻量的 **X（x.com）** Manifest V3 浏览器插件。它只在本地被动读取 X 页面自己请求回来的 GraphQL 数据，不额外发任何接口请求，把隐藏的浏览量放回时间线操作栏，顺带算好每小时流速、火爆值和互关状态，也可以和 **Obsidian Web Clipper + Bases** 配合整理收藏。

![x-plugin 在浅色与深色模式下的时间线与悬停指标卡效果](docs/screenshots/timeline-overview.png)

## 主要功能

- **时间线浏览量与每小时流速**：放在推文底部操作栏点赞按钮后面，作为等宽 `flex: 1` 元素和回复、转发、点赞水平排开。颜色、字体、字号、图标尺寸以及数字基线偏移都会实时从同一栏的原生按钮上采样，在 X 的纯黑、暗蓝、浅色三套主题下都能自然融入。
- **火爆值徽标（双模型切换）**：只对浏览量达到 500 且超过设定阈值（默认 `≥ 55`）的推文显示，放在作者名字右侧；如果和作者互关，会紧跟在「互关」标签右边。Popup 里可以随时切换两种算分方式：
  - **干货模式**（默认）：更看重收藏率、引用转发和相对粉丝基数的破圈倍数，遇到评论远多于点赞、收藏却很少的争议帖会自动压分。
  - **X 推流模式**：参考 X 开源推荐权重（回复×6、引用×5、收藏×4、转发×2、赞×1）和起量速度，适合观察哪些内容更容易获得分发。
- **关注关系标识**：默认在作者昵称旁显示简洁的「互关」与「关注你」徽标；需要排查单向关注时，可在 Popup 子开关里打开「显示单向已关注」（接口缺少关系字段时不渲染，避免误标）。
- **悬停指标卡**：鼠标悬停或键盘聚焦到浏览量、流速或火爆值上，会弹出卡片查看浏览数、破圈倍数、加权互动率、收藏率、**48h 浏览量预测区间**（锚定 X 的 48h 推荐窗口；同一条推文在会话里二次刷新时自动融合实测斜率 `Δviews/Δt`）、争议提示，以及本地账号参考等级（`S` / `A` / `B` / `C`）。
- **原生风格视频 / 动图下载按钮**：仅对包含 MP4 直链的视频推文显示（支持原创与引用推文中的视频），放在右侧 Grok / 书签图标左边。单视频点击直接下载，多视频弹出选择菜单（显示分辨率、时长及「全部下载」），可在 Popup 中开关。
- **Markdown 列表增强（默认关闭）**：在 Popup 中手动开启后，发帖框行首输入或粘贴 `- ` / `* ` 会自动转成 `• `，回车自动续 `• ` 或递增 `1. ` → `2. `，空列表项再回车自动退出；输入法组合态（IME）期间不介入。
- **Obsidian Web Clipper + Bases 衔接**：分工尽量简单。推文正文、超链接、排版和配图全部交给 Web Clipper 原生 `{{content}}` 提取；`x-plugin` 只在推文详情页 `<head>` 里写入单值的 `<meta name="xm-*">` 标签（标题、作者、ID、头像、原推链接、发布时间和摘要），避免评论区内容混进 Bases 表格变成数组。
- **统一数字格式与原生激活圆环**：`1,000–9,999` 的数字在中英文下统一缩写为 `K`（如 `2.7K`），三个注入按钮均复刻 X 原生 `inset: -8px` 蓝色圆形悬停态。
- **中英文界面与自动明暗主题**：默认跟随 X 页面语言或系统语言，也可以在 Popup 里手动切「自动 / 中文 / EN」；配置界面自动跟随浏览器的浅色/深色主题（`prefers-color-scheme`）切换。

## 配置界面

![x-plugin 配置界面自动跟随浏览器浅色与深色主题](docs/screenshots/popup-themes.png)

## 实现原理

1. `src/entrypoints/interceptor.content.ts` 在 `document_start` 阶段注入 `MAIN` world，监听所有 `/i/api/graphql/` 的 `XMLHttpRequest` 和 `fetch` 响应，先做轻量字符串预检再解析包含推文的响应。不写死接口白名单，首页、他人主页（例如 `UserOriginalsTimeline`）、搜索、书签、列表和详情页都能生效。
2. `src/lib/parser.ts` 解析推文和作者字段，兼容 X 新版结构（`core`、`relationship_perspectives`、`relationship_counts`、`tweet_counts`、`profile_bio`）以及旧版 `legacy` 字段。
3. `src/entrypoints/content.ts` 用上限 2,000 条的内存 LRU 缓存保存数据，通过 `requestAnimationFrame` 分批更新 DOM，避免滚动卡顿；打开 `/<user>/status/<id>` 详情页时同步写入 `<meta name="xm-*">`。
4. 所有设置保存在浏览器本地 `chrome.storage`，没有后端服务，也不上报任何数据。

## 技术栈

- [WXT](https://wxt.dev/)（Manifest V3）
- React 19 + TypeScript
- Tailwind CSS v4（Popup 设置面板）
- 原生作用域 CSS + Popover API（内容脚本与悬停卡片）

## 安装方式

### 下载打包产物

每次推送 `v*` 标签后，GitHub Actions 会自动构建并在 [GitHub Releases](https://github.com/kevalin/x-plugin/releases) 发布三个浏览器安装包：

- `x-plugin-<version>-chrome.zip`（Chrome、Arc、Brave、Vivaldi、Chromium）
- `x-plugin-<version>-edge.zip`（Microsoft Edge）
- `x-plugin-<version>-firefox.zip`（Firefox MV3 128+）

### 本地构建

需要 Node.js ≥ 20 和 pnpm。

```bash
pnpm install
pnpm icons    # 生成 public/icon/{16,32,48,128}.png
pnpm build    # 构建 Chrome MV3 -> .output/chrome-mv3
pnpm zip:all  # 一次性打包 Chrome、Edge 和 Firefox 安装包到 .output/
```

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`，Firefox 为 `about:debugging`）。
2. 打开右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择 `.output/chrome-mv3`（或 `.output/edge-mv3` / `.output/firefox-mv3`）。
   （macOS 文件选择框里按 `⌘ + ⇧ + .` 可以显示隐藏的 `.output` 目录，也可以按 `⌘ + ⇧ + G` 直接粘贴路径。）
4. 刷新 `https://x.com` 即可看到效果。

## Obsidian 配置（可选）

![适配 Minimal 主题的 Obsidian Bases 推文卡片视图](docs/screenshots/obsidian-cards.png)

1. 打开 **Obsidian Web Clipper** 设置，导入 `obsidian/x-plugin-web-clipper.json`（也可以直接点 Popup 底部的「复制 Clipper JSON」）。记得把通用 **Default** 模板留在列表最顶部、把 **X Post** 放在下面——未命中任何触发规则的网页会默认回落到列表里的第一个模板。
2. 把 `obsidian/X-Bookmarks.base` 放进你的 Obsidian 库（比如 `Bases/X-Bookmarks.base`）。
3. 如果想使用适配 Minimal 主题的卡片样式，把 `obsidian/x-bookmarks-base.css` 复制到 `<你的库>/.obsidian/snippets/`，在「设置 → 外观 → CSS 代码片段」里打开 `x-bookmarks-base`。样式通过 `:has(.xm-tweet-card)` 限定作用域，不会影响库里的其他 Base。
4. 在 `x.com` 打开任意推文详情页，用 Web Clipper 剪藏即可。

> **兼容性说明**：内部 `<meta name="xm-*">` 标签名保持不变，之前导入过模板的话不用修改字段名。

## 目录结构

```text
├── .github/workflows/
│   ├── ci.yml                      # 类型检查与多浏览器打包 CI
│   └── release.yml                 # 自动发布 Chrome / Edge / Firefox Release 包
├── obsidian/
│   ├── x-plugin-web-clipper.json   # Web Clipper 模板
│   ├── X-Bookmarks.base            # Obsidian Bases 卡片与表格视图
│   └── x-bookmarks-base.css        # 适配 Minimal 主题的 CSS 片段（可选）
├── public/icon/                    # 生成的 PNG 图标（16/32/48/128）
├── scripts/generate-icons.mjs      # 纯 Node PNG 图标生成脚本
├── src/
│   ├── content/
│   │   ├── clipper-meta.ts         # 单值 <meta name="xm-*"> 元数据桥接
│   │   ├── dom-injector.ts         # 底部操作栏与作者行注入逻辑
│   │   ├── hovercard.ts            # 复用的顶层指标悬停卡
│   │   ├── markdown-composer.ts    # 可选的 Draft.js Markdown 列表增强
│   │   ├── styles.css              # 三套主题 token 与布局样式
│   │   └── video-menu.ts           # 多视频下载选择菜单
│   ├── entrypoints/
│   │   ├── background.ts           # 无状态 MV3 service worker
│   │   ├── content.ts              # 隔离世界内容脚本与 LRU 缓存
│   │   ├── interceptor.content.ts  # MAIN world 被动 XHR/fetch 监听
│   │   └── popup/                  # React + Tailwind 设置面板
│   └── lib/
│       ├── i18n.ts                 # 中英文文案与语言检测
│       ├── markdown-list.ts        # 行首 Markdown 列表转换函数
│       ├── metrics.ts              # 干货模式与 X 推流模式评分公式
│       ├── obsidian-template.ts    # Popup 内置复制用模板
│       ├── parser.ts               # X GraphQL 推文与用户解析
│       ├── storage.ts              # WXT 本地存储定义
│       └── types.ts                # 共享 TypeScript 类型
├── wxt.config.ts
├── CONTRIBUTING.md
└── LICENSE
```

## 隐私说明

- 只读取浏览器当前标签页在 `x.com` / `twitter.com` 已经拿到手的响应数据。
- 不会发送 cookie、推文内容或任何浏览信息到外部服务器。
- 不会主动向 X 发起额外接口请求。
- 清单权限仅申请 `storage`，host 权限仅限于 `https://x.com/*` 与 `https://twitter.com/*`。

## 许可协议

[MIT](LICENSE)
