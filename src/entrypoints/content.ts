import '@/content/styles.css';
import { clearClipperMeta, syncFocalClipperMeta } from '@/content/clipper-meta';
import { extractTweetIdFromArticle, renderArticleOverlay } from '@/content/dom-injector';
import { TelemetryHovercard } from '@/content/hovercard';
import { MarkdownComposer } from '@/content/markdown-composer';
import { VideoPickerMenu } from '@/content/video-menu';
import { settingsStorage, statsStorage } from '@/lib/storage';
import {
  DEFAULT_SETTINGS,
  XPLUGIN_MSG_CHANNEL,
  type TweetRecord,
  type UserSettings,
  type ViewSnapshot,
  type XPluginGraphQLMessage,
} from '@/lib/types';

const READY_CHANNEL = '__X_PLUGIN_READY_V1__';
const MAX_CACHE_SIZE = 2000;
const MAX_SNAPSHOT_SIZE = 1000;
const MIN_SNAPSHOT_DELTA_MS = 2 * 60 * 1000; // 2 minutes

type XTheme = 'dark' | 'dim' | 'light';

function detectXTheme(): XTheme {
  if (!document.body) return 'dark';
  const bg = getComputedStyle(document.body).backgroundColor;
  const match = bg.match(/\d+/g);
  if (!match || match.length < 3) return 'dark';
  const r = Number(match[0]);
  const g = Number(match[1]);
  const b = Number(match[2]);
  if (r > 220 && g > 220 && b > 220) return 'light';
  if (b > r + 8 && b > 30) return 'dim'; // X Dim is rgb(21, 32, 43)
  return 'dark';
}

function syncXThemeAttribute(): boolean {
  const theme = detectXTheme();
  if (document.documentElement.dataset.xmTheme !== theme) {
    document.documentElement.dataset.xmTheme = theme;
    return true;
  }
  return false;
}

class TweetStore {
  private map = new Map<string, TweetRecord>();
  private prevSnapshots = new Map<string, ViewSnapshot>();

  public upsertBatch(tweets: TweetRecord[]): number {
    let added = 0;
    for (const tweet of tweets) {
      const existing = this.map.get(tweet.id);
      if (!existing) {
        added += 1;
      } else if (
        existing.views !== null &&
        tweet.views !== null &&
        tweet.capturedAt - existing.capturedAt >= MIN_SNAPSHOT_DELTA_MS
      ) {
        // Keep the earlier observation so projection can blend live measured Δviews/Δt
        this.prevSnapshots.delete(tweet.id);
        this.prevSnapshots.set(tweet.id, { views: existing.views, ts: existing.capturedAt });
        while (this.prevSnapshots.size > MAX_SNAPSHOT_SIZE) {
          const oldestSnap = this.prevSnapshots.keys().next().value;
          if (oldestSnap === undefined) break;
          this.prevSnapshots.delete(oldestSnap);
        }
      }

      this.map.delete(tweet.id);
      const merged: TweetRecord = existing
        ? {
            ...tweet,
            views: tweet.views ?? existing.views,
            viewsState: tweet.viewsState ?? existing.viewsState,
            videos: tweet.videos.length > 0 ? tweet.videos : existing.videos,
          }
        : tweet;
      this.map.set(tweet.id, merged);
    }

    while (this.map.size > MAX_CACHE_SIZE) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      this.map.delete(oldestKey);
    }

    return added;
  }

  public get(id: string): TweetRecord | undefined {
    return this.map.get(id);
  }

  public getPrevSnapshot(id: string): ViewSnapshot | undefined {
    return this.prevSnapshots.get(id);
  }

  public get size(): number {
    return this.map.size;
  }
}

export default defineContentScript({
  matches: ['https://x.com/*', 'https://twitter.com/*'],
  runAt: 'document_start',
  async main(ctx) {
    const store = new TweetStore();
    const hovercard = new TelemetryHovercard();
    const videoMenu = new VideoPickerMenu();
    const stored = await settingsStorage.getValue().catch(() => DEFAULT_SETTINGS);
    let settings: UserSettings = { ...DEFAULT_SETTINGS, ...stored };
    const markdownComposer = new MarkdownComposer(
      () => settings.enabled && settings.markdownComposer,
    );

    const pendingArticles = new Set<HTMLElement>();
    let rafScheduled = false;
    let statsTimer: number | null = null;
    let observer: MutationObserver | null = null;
    let themeObserver: MutationObserver | null = null;

    const flushBatch = () => {
      rafScheduled = false;
      if (pendingArticles.size === 0) return;

      const batch = Array.from(pendingArticles);
      pendingArticles.clear();

      const MAX_PER_FRAME = 16;
      const nowChunk = batch.slice(0, MAX_PER_FRAME);
      const rest = batch.slice(MAX_PER_FRAME);

      for (const article of nowChunk) {
        if (!article.isConnected) continue;
        const tweetId = extractTweetIdFromArticle(article);
        if (!tweetId) continue;
        const record = store.get(tweetId);
        if (!record) continue;
        renderArticleOverlay(
          article,
          record,
          settings,
          hovercard,
          videoMenu,
          (id) => store.get(id),
          (id) => store.getPrevSnapshot(id),
        );
      }

      syncFocalClipperMeta(settings.enabled && settings.obsidianHooks, (id) => store.get(id));

      if (rest.length > 0) {
        for (const item of rest) pendingArticles.add(item);
        scheduleFlush();
      }
    };

    const scheduleFlush = () => {
      if (rafScheduled) return;
      rafScheduled = true;
      requestAnimationFrame(flushBatch);
    };

    const enqueueAllArticles = (root: ParentNode = document) => {
      const articles = root.querySelectorAll<HTMLElement>('article[data-testid="tweet"]');
      if (articles.length === 0) return;
      for (const article of articles) {
        pendingArticles.add(article);
      }
      scheduleFlush();
    };

    const persistStatsDebounced = () => {
      if (statsTimer !== null) return;
      statsTimer = window.setTimeout(async () => {
        statsTimer = null;
        try {
          await statsStorage.setValue({
            tweetsCaptured: store.size,
            lastUpdated: Date.now(),
          });
        } catch {
          // Ignore invalidated context
        }
      }, 800);
    };

    // 1. Attach GraphQL message listener immediately at document_start
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as Partial<XPluginGraphQLMessage> | null;
      if (!data || data.channel !== XPLUGIN_MSG_CHANNEL || !Array.isArray(data.tweets)) return;

      store.upsertBatch(data.tweets);
      persistStatsDebounced();
      syncFocalClipperMeta(settings.enabled && settings.obsidianHooks, (id) => store.get(id));
      enqueueAllArticles();
    };
    window.addEventListener('message', onMessage);

    window.postMessage({ channel: READY_CHANNEL }, window.location.origin);

    // 2. React to live settings updates from Popup (including language switching)
    const unwatchSettings = settingsStorage.watch((next) => {
      settings = { ...DEFAULT_SETTINGS, ...(next ?? {}) };
      if (!settings.enabled || !settings.showHovercard) {
        void hovercard.hideNow();
      }
      if (!settings.enabled || !settings.showVideoDownload) {
        videoMenu.hide();
      }
      syncFocalClipperMeta(settings.enabled && settings.obsidianHooks, (id) => store.get(id));
      enqueueAllArticles();
    });

    // 3. Observe DOM mutations and X theme changes once document.body exists
    const startDomObserver = () => {
      if (observer || !document.body) return;

      syncXThemeAttribute();
      themeObserver = new MutationObserver(() => {
        if (syncXThemeAttribute()) {
          enqueueAllArticles();
        }
      });
      themeObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['style', 'class'],
      });

      observer = new MutationObserver((mutations) => {
        let found = false;
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (
              node.classList.contains('xm-bar-item') ||
              node.classList.contains('xm-dl-item') ||
              node.classList.contains('xm-mutual-badge') ||
              node.classList.contains('xm-viral-pill')
            ) {
              continue;
            }
            if (node.matches('article[data-testid="tweet"]')) {
              pendingArticles.add(node);
              found = true;
            } else {
              const nested = node.querySelectorAll<HTMLElement>('article[data-testid="tweet"]');
              if (nested.length > 0) {
                for (const art of nested) pendingArticles.add(art);
                found = true;
              } else {
                const pendingParent = node.closest<HTMLElement>(
                  'article[data-testid="tweet"][data-xm-dl-pending="1"]',
                );
                if (pendingParent) {
                  pendingArticles.add(pendingParent);
                  found = true;
                }
              }
            }
          }
        }
        if (found) {
          scheduleFlush();
        } else {
          syncFocalClipperMeta(settings.enabled && settings.obsidianHooks, (id) => store.get(id));
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });

      enqueueAllArticles();
    };

    if (document.body) {
      startDomObserver();
    } else {
      window.addEventListener('DOMContentLoaded', startDomObserver, { once: true });
    }

    const onScroll = () => {
      if (hovercard.getActiveTrigger()) {
        void hovercard.hideNow();
      }
      if (videoMenu.isOpen()) {
        videoMenu.hide();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (videoMenu.isOpen() && !videoMenu.containsTarget(e.target)) {
        videoMenu.hide();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void hovercard.hideNow();
        videoMenu.hide();
      }
    };
    const onPopState = () => {
      videoMenu.hide();
      syncFocalClipperMeta(settings.enabled && settings.obsidianHooks, (id) => store.get(id));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);

    ctx.onInvalidated(() => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
      observer?.disconnect();
      themeObserver?.disconnect();
      unwatchSettings();
      hovercard.destroy();
      videoMenu.destroy();
      markdownComposer.destroy();
      clearClipperMeta();
      if (statsTimer !== null) window.clearTimeout(statsTimer);
    });
  },
});
