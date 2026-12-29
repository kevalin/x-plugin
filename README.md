# x-plugin

[English](README.md) · [简体中文](README.zh-CN.md)

A lightweight Manifest V3 browser extension for **X (x.com)**. It passively reads X's own GraphQL responses—with zero extra API requests—to bring back timeline view counts, show hourly velocity, flag mutual follows and breakout posts, and pass clean metadata to **Obsidian Web Clipper + Bases**.

![x-plugin timeline overlays and telemetry hovercard in Light and Dark themes](docs/screenshots/timeline-overview.png)

## Features

- **Native View Counts & Hourly Velocity**: Placed in the tweet bottom action bar as equal-width `flex: 1` items right after Like (`Views`, `Views/h`). Color, font family, font size, icon size, and baseline alignment are sampled live from X's neighboring buttons so they blend into Lights Out, Dim, and Light themes without looking pasted on.
- **Viral Score Badge (Dual Model)**: Shown quietly next to the author name (and right after the mutual badge when present) only for posts with ≥ 500 views that clear your threshold (`≥ 55` by default). Switch models live from the popup:
  - **Curated** (default): emphasizes bookmarks, quote/repost shares, and follower breakout ratio, while penalizing likely rage-bait / ratio threads.
  - **X Algo**: mirrors relative interaction weights from X's open-source Heavy Ranker (`Reply×6 · Quote×5 · Bookmark×4 · Retweet×2 · Like×1`) plus early velocity.
- **Relationship Badges**: Shows concise **Mutual** and **Follows** badges next to the author's display name by default, plus an optional **Show following only** sub-toggle in the popup when you want to spot one-way follows (missing API fields are ignored to prevent false labels).
- **Telemetry Hovercard**: Hover or focus the view count, velocity, or score badge to inspect impressions, breakout ratio, weighted engagement, bookmark rate, a **48h views forecast range** (anchored to X's 48h recommendation window, blending real measured `Δviews/Δt` when a post is seen twice in session), ratio warning (when replies heavily outpace likes), and a local heuristic author quality grade (`S` / `A` / `B` / `C`).
- **Native Video & GIF Download Button**: Shown only on tweets carrying direct MP4 variants (including quoted video tweets), tucked right before Grok/Bookmark with native hover halos. Single videos download immediately; multi-video tweets open a compact picker menu with resolution, duration, and **Download all**. Toggleable in the popup.
- **Markdown List Helper (Opt-in)**: Disabled by default. When turned on in the popup, line-start `- ` / `* ` turns into `• ` (both while typing and on paste), `Enter` continues `• ` or increments `1. ` → `2. `, and an empty item exits the list. Skips IME composition states.
- **Obsidian Web Clipper + Bases Bridge**: Follows a minimal split—Obsidian Web Clipper handles tweet body, hyperlinks, formatting, and images natively via `{{content}}`, while `x-plugin` injects clean single-valued `<meta name="xm-*">` tags for the focal tweet so Bases never receives comment-thread arrays or broken titles.
- **Unified Compact Numbers & Native Hover Halos**: Numbers from `1,000`–`9,999` format as `K` (e.g. `2.7K`) across both locales, and all injected action-bar buttons reuse X's exact `inset: -8px` circular blue hover halo.
- **Bilingual UI & Auto Theme (EN / ZH · Light / Dark)**: Auto-detects X's page language or system locale with a live `Auto / 中文 / EN` switcher, and automatically matches the browser's light/dark color scheme (`prefers-color-scheme`).

## Popup Settings

![x-plugin popup automatically synced to browser Light and Dark themes](docs/screenshots/popup-themes.png)

## How It Works

1. `src/entrypoints/interceptor.content.ts` runs in the `MAIN` world at `document_start`, hooking `XMLHttpRequest` and `fetch` for any `/i/api/graphql/` response that contains tweet objects (no fragile endpoint allowlist—works across Home, Profiles such as `UserOriginalsTimeline`, Search, Bookmarks, Lists, and Detail views).
2. `src/lib/parser.ts` extracts tweet counts, timestamps, and author profile fields, supporting both X's modular schema (`core`, `relationship_perspectives`, `relationship_counts`, `tweet_counts`, `profile_bio`) and legacy fallbacks.
3. `src/entrypoints/content.ts` caches records in an in-memory LRU map (max 2,000 tweets), batches DOM updates with `requestAnimationFrame`, and syncs `<meta name="xm-*">` tags on `/<user>/status/<id>` detail pages.
4. All settings live locally in `chrome.storage` via WXT storage. No telemetry, no external servers, no extra network requests.

## Tech Stack

- [WXT](https://wxt.dev/) (Manifest V3)
- React 19 + TypeScript
- Tailwind CSS v4 (popup)
- Vanilla scoped CSS + Popover API (content script, for fast virtual-scroll performance)

## Installation

### Download Prebuilt Packages

Prebuilt packages for **Chrome / Arc / Brave / Vivaldi**, **Microsoft Edge**, and **Firefox (MV3 128+)** are published automatically on [GitHub Releases](https://github.com/kevalin/x-plugin/releases) whenever a `v*` tag is pushed:

- `x-plugin-<version>-chrome.zip` (Chrome, Arc, Brave, Vivaldi, Chromium)
- `x-plugin-<version>-edge.zip` (Microsoft Edge)
- `x-plugin-<version>-firefox.zip` (Firefox 128+)

### Build Locally

Requires Node.js ≥ 20 and pnpm.

```bash
pnpm install
pnpm icons    # generates public/icon/{16,32,48,128}.png
pnpm build    # Chrome MV3 -> .output/chrome-mv3
pnpm zip:all  # generates Chrome, Edge & Firefox zip packages in .output/
```

1. Open `chrome://extensions` (or `edge://extensions` / `about:debugging` for Firefox).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select `.output/chrome-mv3` (or `.output/edge-mv3` / `.output/firefox-mv3`).
   *(Tip: on macOS, press `⌘ + ⇧ + .` in the file picker to reveal the hidden `.output` folder, or `⌘ + ⇧ + G` to jump directly to the path.)*
4. Refresh `https://x.com`.

## Obsidian Setup (Optional)

![Minimal-theme Obsidian Bases tweet cards](docs/screenshots/obsidian-cards.png)

1. Open **Obsidian Web Clipper** → **Settings** → **Templates** → **Import**, and import `obsidian/x-plugin-web-clipper.json` (or click **Clipper JSON** inside the `x-plugin` popup). Keep your general **Default** template at the top of the list and place **X Post** below it—when a page matches no trigger, Web Clipper falls back to the first template.
2. Copy `obsidian/X-Bookmarks.base` into your vault (for example, `Bases/X-Bookmarks.base`).
3. Optional Minimal-theme card styling: copy `obsidian/x-bookmarks-base.css` into `<YourVault>/.obsidian/snippets/` and enable `x-bookmarks-base` under **Settings → Appearance → CSS snippets**. The snippet scopes itself with `:has(.xm-tweet-card)`, so other Bases in your vault are unaffected.
4. Open any tweet detail page on `x.com` and clip it with Web Clipper.

> **Note on existing templates**: The internal `<meta name="xm-*">` tag names are intentionally kept stable so existing imported templates keep working without edits.

## Project Structure

```text
├── .github/workflows/
│   ├── ci.yml                      # Typecheck & multi-browser package CI
│   └── release.yml                 # Automated Chrome / Edge / Firefox release
├── obsidian/
│   ├── x-plugin-web-clipper.json   # Web Clipper template
│   ├── X-Bookmarks.base            # Obsidian Bases cards & table views
│   └── x-bookmarks-base.css        # Optional Minimal-theme CSS snippet
├── public/icon/                    # Generated PNG icons (16/32/48/128)
├── scripts/generate-icons.mjs      # Pure-Node PNG icon generator
├── src/
│   ├── content/
│   │   ├── clipper-meta.ts         # Single-valued <meta name="xm-*"> bridge
│   │   ├── dom-injector.ts         # Native action-bar & author-row injector
│   │   ├── hovercard.ts            # Shared top-layer telemetry hovercard
│   │   ├── markdown-composer.ts    # Opt-in Draft.js Markdown list helper
│   │   ├── styles.css              # Dark / Dim / Light tokens & layout
│   │   └── video-menu.ts           # Multi-video download picker popover
│   ├── entrypoints/
│   │   ├── background.ts           # Minimal stateless MV3 service worker
│   │   ├── content.ts              # Isolated content script & LRU store
│   │   ├── interceptor.content.ts  # MAIN-world passive XHR/fetch hook
│   │   └── popup/                  # React + Tailwind settings popup
│   └── lib/
│       ├── i18n.ts                 # EN / ZH strings & locale detection
│       ├── markdown-list.ts        # Line-start Markdown list helpers
│       ├── metrics.ts              # Curated & X Algo scoring formulas
│       ├── obsidian-template.ts    # Bundled template strings for popup copy
│       ├── parser.ts               # X GraphQL tweet/user parser
│       ├── storage.ts              # WXT local storage definitions
│       └── types.ts                # Shared TypeScript types
├── wxt.config.ts
├── CONTRIBUTING.md
└── LICENSE
```

## Privacy

- Passively inspects responses already fetched by your own browser tab on `x.com` / `twitter.com`.
- Never sends your cookies, tweets, or browsing data anywhere.
- Never issues additional API requests to X.
- Requests only `storage` permission and `https://x.com/*` / `https://twitter.com/*` host permissions.

## License

[MIT](LICENSE)
