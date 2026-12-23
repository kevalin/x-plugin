import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export const REPO_URL = 'https://github.com/kevalin/x-plugin';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser }) => ({
    name: 'x-plugin',
    description:
      'Restores timeline view counts and hourly velocity on X, adds viral score and mutual badges, telemetry hovercards, and Obsidian Web Clipper metadata hooks.',
    version: '0.2.0',
    homepage_url: REPO_URL,
    permissions: ['storage', 'downloads'],
    host_permissions: ['https://x.com/*', 'https://twitter.com/*'],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'x-plugin@kevalin.github.io',
              strict_min_version: '128.0',
              data_collection_permissions: {
                required: ['none'],
              },
            },
          },
        }
      : {}),
  }),
});
