# Contributing

Contributions, bug reports, and UI calibration fixes are welcome.

## Local Development

```bash
pnpm install
pnpm icons    # optional: regenerate PNG icons in public/icon/
pnpm dev      # watch mode with HMR
```

## Checks Before Opening a PR

```bash
pnpm typecheck
pnpm build
```

If you change `obsidian/X-Bookmarks.base` or `obsidian/x-plugin-web-clipper.json`, keep the matching constants in `src/lib/obsidian-template.ts` in sync so the popup copy buttons match the files in `obsidian/`.

## Design Guidelines

- Keep all GraphQL access strictly passive (no extra API requests fired on scroll).
- Match X's native action-bar styling by sampling live computed styles instead of hardcoding colors or font sizes.
- When changing Obsidian Web Clipper metadata names (`xm-*`), note that it is a breaking change for existing imported templates.
