import { getMessages, resolveLocale, type ResolvedLocale } from '@/lib/i18n';
import {
  computeMetrics,
  formatCompactNumber,
  formatPercent,
  formatRatio,
} from '@/lib/metrics';
import {
  XPLUGIN_DOWNLOAD_VIDEO_MSG,
  type ComputedMetrics,
  type DownloadVideoRequest,
  type DownloadVideoResponse,
  type TweetRecord,
  type TweetVideoMedia,
  type UserSettings,
  type ViewSnapshot,
} from '@/lib/types';
import { HOVERCARD_ID, TelemetryHovercard } from './hovercard';
import type { VideoPickerMenu } from './video-menu';

const STATUS_LINK_RE = /\/status\/(\d+)/;

/**
 * Exact native X 4-bar analytics/views SVG path (24x24, rendered at 18.75px).
 */
function wrapIconWithHalo(svg: SVGSVGElement): HTMLSpanElement {
  const wrap = document.createElement('span');
  wrap.className = 'xm-icon-wrap';
  wrap.appendChild(svg);
  return wrap;
}

function createNativeXViewsSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('xm-bar-icon', 'xm-bar-icon--fill');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z',
  );
  svg.appendChild(path);
  return svg;
}

/**
 * Crisp 24x24 pure-fill velocity trend path matching X's exact 2px geometric icon style.
 */
function createNativeXVelocitySvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('xm-bar-icon', 'xm-bar-icon--fill');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M3.71 18.21L2.29 16.79L9.2 9.88L13 13.68L17.59 9.09H14.5v-2H21v6.5h-2v-3.09L13 16.5L9.2 12.7z',
  );
  svg.appendChild(path);
  return svg;
}

/**
 * Exact mirror of X's native Share icon (identical x=3..21, y=15..21, r=2.5 tray & 2px arrow bevel).
 */
function createNativeXDownloadSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('xm-bar-icon', 'xm-bar-icon--fill');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M12 16.41l-5.7-5.7 1.41-1.42L11 12.59V3h2v9.59l3.29-3.3 1.41 1.42L12 16.41zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z',
  );
  svg.appendChild(path);
  return svg;
}

/**
 * Exact 24x24 pure-fill X checkmark geometry.
 */
function createCheckSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('xm-bar-icon', 'xm-bar-icon--fill');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M9.64 18.952l-5.55-4.861 1.317-1.504 3.951 3.459 8.459-10.948L19.4 6.32 9.64 18.952z',
  );
  svg.appendChild(path);
  return svg;
}

function buildVideoFilename(tweet: TweetRecord, video: TweetVideoMedia, index: number): string {
  const handle = (tweet.author.screenName || 'x').replace(/[^A-Za-z0-9_]/g, '');
  const suffix = tweet.videos.length > 1 ? `-${index + 1}` : '';
  const kindTag = video.kind === 'animated_gif' ? '-gif' : '';
  return `${handle}-${tweet.id}${suffix}${kindTag}.mp4`;
}

async function triggerVideoDownload(
  tweet: TweetRecord,
  video: TweetVideoMedia,
  index: number,
): Promise<boolean> {
  const req: DownloadVideoRequest = {
    type: XPLUGIN_DOWNLOAD_VIDEO_MSG,
    url: video.url,
    filename: buildVideoFilename(tweet, video, index),
  };
  try {
    const res = (await browser.runtime.sendMessage(req)) as DownloadVideoResponse | undefined;
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function extractTweetIdFromArticle(article: HTMLElement): string | null {
  const timeEl = article.querySelector('time');
  const timeLink = timeEl?.closest('a[href*="/status/"]') as HTMLAnchorElement | null;
  if (timeLink?.href) {
    const m = STATUS_LINK_RE.exec(timeLink.href);
    if (m?.[1]) return m[1];
  }

  const links = article.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]');
  for (const link of links) {
    if (link.closest('[role="link"][tabindex="0"]')) continue;
    const m = STATUS_LINK_RE.exec(link.href);
    if (m?.[1]) return m[1];
  }

  const pageMatch = STATUS_LINK_RE.exec(window.location.pathname);
  if (pageMatch?.[1]) {
    const allArticles = document.querySelectorAll('article[data-testid="tweet"]');
    if (allArticles[0] === article) {
      return pageMatch[1];
    }
  }

  return null;
}

function applyObsidianDataHooks(
  article: HTMLElement,
  tweet: TweetRecord,
  metrics: ComputedMetrics,
  enabled: boolean,
): void {
  if (!enabled) {
    for (const attr of Array.from(article.attributes)) {
      if (attr.name.startsWith('data-x-')) {
        article.removeAttribute(attr.name);
      }
    }
    return;
  }

  article.dataset.xTweetId = tweet.id;
  article.dataset.xViews = tweet.views !== null ? String(tweet.views) : '';
  article.dataset.xViewsFormatted = tweet.views !== null ? formatCompactNumber(tweet.views, 'en') : '';
  article.dataset.xViewsPerHour =
    tweet.views !== null ? `${formatCompactNumber(metrics.viewsPerHour, 'en')}/h` : '';
  article.dataset.xViralScore = String(metrics.viralScore);
  article.dataset.xViralTier = metrics.viralTier;
  article.dataset.xScoringMode = metrics.scoringMode;
  article.dataset.xEngagementRate = formatPercent(metrics.engagementRate);
  article.dataset.xBookmarkRate = formatPercent(metrics.bookmarkRate);
  article.dataset.xBreakoutRatio = formatRatio(metrics.breakoutRatio);
  article.dataset.xBookmarks = String(tweet.bookmarks);
  article.dataset.xLikes = String(tweet.likes);
  article.dataset.xRetweets = String(tweet.retweets);
  article.dataset.xAuthorHandle = tweet.author.screenName;
  article.dataset.xAuthorFollowers = String(tweet.author.followers);
  article.dataset.xAuthorQuality = `${metrics.authorQuality.grade} (${metrics.authorQuality.score})`;
  article.dataset.xMutual = String(metrics.isMutual);
  article.dataset.xRelationship = metrics.relationship;
}

function removeInjectedUI(article: HTMLElement): void {
  article
    .querySelectorAll(
      '.xm-bar-item, .xm-dl-item, .xm-action-slot, .xm-header-metrics, .xm-mutual-badge, .xm-viral-pill',
    )
    .forEach((n) => n.remove());
  delete article.dataset.xmRenderedId;
  delete article.dataset.xmRenderedSig;
  delete article.dataset.xmDlPending;
}

/**
 * Finds the exact container and insertion sibling for the video download icon so it sits
 * immediately to the left of the Grok button (or left of Bookmark / Share if Grok is absent),
 * matching the exact right-cluster flex alignment of X's native icons.
 */
function findRightClusterAnchor(
  group: HTMLElement,
): { container: HTMLElement; beforeNode: HTMLElement; refBtn: HTMLElement; hasGrok: boolean } | null {
  const isStandardActionSlot = (el: Element): boolean => {
    if (el.classList.contains('xm-bar-item') || el.classList.contains('xm-dl-item')) return true;
    return Boolean(
      el.querySelector(
        '[data-testid="reply"], [data-testid="retweet"], [data-testid="unretweet"], [data-testid="like"], [data-testid="unlike"], a[href*="/analytics"]',
      ),
    );
  };

  // Prefer Bookmark button; fall back to Share button (handles lazy Timeline hydration)
  const shareBtn = Array.from(group.querySelectorAll<HTMLElement>('button')).find((btn) =>
    /share|分享/i.test(btn.getAttribute('aria-label') ?? ''),
  );
  const anchorBtn =
    group.querySelector<HTMLElement>('[data-testid="bookmark"], [data-testid="removeBookmark"]') ??
    shareBtn ??
    null;
  if (!anchorBtn) return null;

  // Locate the lowest ancestor of anchorBtn (within group) that holds multiple buttons/slots
  let slot: HTMLElement = anchorBtn;
  while (slot.parentElement && slot.parentElement !== group) {
    const parent = slot.parentElement;
    const siblingButtons = parent.querySelectorAll('button, a[role="link"]').length;
    if (siblingButtons > 1 && parent.children.length >= 2) {
      break;
    }
    slot = parent;
  }

  const container = slot.parentElement;
  if (!container) return null;

  // Walk left past Bookmark if we anchored on Share, then check for icon-only Grok button
  let beforeNode: HTMLElement = slot;
  let refBtn: HTMLElement = anchorBtn;
  let hasGrok = false;
  const prev = slot.previousElementSibling;
  if (prev instanceof HTMLElement && !isStandardActionSlot(prev)) {
    const prevBtn = prev.querySelector<HTMLElement>('button, a[role="link"]');
    const aria = prevBtn?.getAttribute('aria-label') ?? '';
    const hasText = (prevBtn?.textContent ?? '').trim().length > 0;
    if (prevBtn && !hasText) {
      beforeNode = prev;
      refBtn = prevBtn;
      hasGrok = /grok/i.test(aria);
    }
  }

  return { container, beforeNode, refBtn, hasGrok };
}

/**
 * Finds the direct child of `div[role="group"]` containing the Like button so we can
 * insert Views and Velocity as equal-width `flex: 1` siblings right after Like and
 * before the right-hand Grok/Bookmark/Share cluster.
 */
function findActionBarAnchor(
  article: HTMLElement,
): { group: HTMLElement; afterNode: HTMLElement | null } | null {
  const group = article.querySelector<HTMLElement>('div[role="group"]');
  if (!group) return null;

  const likeBtn = group.querySelector<HTMLElement>('[data-testid="like"], [data-testid="unlike"]');
  if (likeBtn) {
    let slot: HTMLElement | null = likeBtn;
    while (slot && slot.parentElement !== group) {
      slot = slot.parentElement;
    }
    if (slot && slot.parentElement === group) {
      return { group, afterNode: slot };
    }
  }

  return { group, afterNode: null };
}

interface NativeActionStyle {
  color: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  lineHeight: string;
  iconSize: string;
  countOffsetY: string;
  countGap: string;
}

/**
 * Samples the exact live computed style & optical geometry from X's native action bar:
 * - Color & icon size from an un-activated Reply/Retweet/Bookmark SVG.
 * - Font family, size, weight, line-height, icon-to-count gap, and baseline Y offset
 *   strictly from a real native count leaf (`[data-testid="app-text-transition-container"] span`)
 *   so Timeline (18.75px) and TweetDetail (22.5px) both align to 0.5px.
 */
function sampleNativeActionStyle(group: HTMLElement): NativeActionStyle | null {
  const refBtn = group.querySelector<HTMLElement>(
    '[data-testid="reply"], [data-testid="retweet"], [data-testid="bookmark"]',
  );
  if (!refBtn) return null;

  const refSvg = refBtn.querySelector<SVGSVGElement>('svg');
  const color = getComputedStyle(refSvg ?? refBtn).color;
  const svgRect = refSvg?.getBoundingClientRect();

  // Look for a real rendered count span in this action bar first, then any tweet on the page
  const refCount =
    group.querySelector<HTMLElement>('[data-testid="app-text-transition-container"]') ??
    document.querySelector<HTMLElement>(
      'article[data-testid="tweet"] div[role="group"] [data-testid="app-text-transition-container"]',
    );

  const countLeaf = refCount?.querySelector<HTMLElement>('span') ?? refCount;
  const countStyle = countLeaf ? getComputedStyle(countLeaf) : null;
  const btnStyle = getComputedStyle(refBtn);

  // Measure live vertical offset & horizontal gap between a native count and its own SVG
  let countOffsetY = 0;
  let countGap = 4;
  const countBtnSvg = refCount?.closest('button')?.querySelector<SVGSVGElement>('svg');
  if (countLeaf && countBtnSvg) {
    const cr = countLeaf.getBoundingClientRect();
    const sr = countBtnSvg.getBoundingClientRect();
    if (cr.height > 0 && sr.height > 0) {
      const deltaY = cr.top + cr.height / 2 - (sr.top + sr.height / 2);
      countOffsetY = Math.max(-2, Math.min(3, Math.round(deltaY * 2) / 2));
      const gapX = cr.left - sr.right;
      if (gapX >= 2 && gapX <= 12) {
        countGap = Math.round(gapX);
      }
    }
  }

  return {
    color,
    fontFamily: countStyle?.fontFamily ?? btnStyle.fontFamily,
    fontSize: countStyle?.fontSize ?? '13px',
    fontWeight: countStyle?.fontWeight ?? '400',
    lineHeight: countStyle?.lineHeight ?? '16px',
    iconSize: svgRect && svgRect.width > 12 ? `${svgRect.width}px` : '18.75px',
    countOffsetY: `${countOffsetY}px`,
    countGap: `${countGap}px`,
  };
}

function applyNativeActionStyle(item: HTMLElement, style: NativeActionStyle | null): void {
  if (!style) return;
  item.style.setProperty('--xm-bar-fg', style.color);
  item.style.setProperty('--xm-bar-font', style.fontFamily);
  item.style.setProperty('--xm-bar-fs', style.fontSize);
  item.style.setProperty('--xm-bar-fw', style.fontWeight);
  item.style.setProperty('--xm-bar-lh', style.lineHeight);
  item.style.setProperty('--xm-icon-bar', style.iconSize);
  item.style.setProperty('--xm-bar-count-dy', style.countOffsetY);
  item.style.setProperty('--xm-bar-count-gap', style.countGap);
}

function bindHovercardEvents(
  trigger: HTMLElement,
  hovercard: TelemetryHovercard,
  getRecord: () => { tweet: TweetRecord; metrics: ComputedMetrics } | null,
  getLocale: () => ResolvedLocale,
  isHovercardEnabled: () => boolean,
): void {
  trigger.setAttribute('aria-describedby', HOVERCARD_ID);

  const open = () => {
    if (!isHovercardEnabled()) return;
    const rec = getRecord();
    if (!rec) return;
    hovercard.scheduleShow(trigger, rec.tweet, rec.metrics, getLocale());
  };

  const close = () => {
    hovercard.scheduleHide(130);
  };

  trigger.addEventListener('mouseenter', open);
  trigger.addEventListener('mouseleave', close);
  trigger.addEventListener('focus', open);
  trigger.addEventListener('blur', close);
  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    open();
  });
}

export function renderArticleOverlay(
  article: HTMLElement,
  tweet: TweetRecord,
  settings: UserSettings,
  hovercard: TelemetryHovercard,
  videoMenu: VideoPickerMenu,
  getTweetById: (id: string) => TweetRecord | undefined,
  getPrevSnapshot: (id: string) => ViewSnapshot | undefined,
): void {
  if (!settings.enabled) {
    removeInjectedUI(article);
    applyObsidianDataHooks(article, tweet, computeMetrics(tweet, settings.scoringMode), false);
    return;
  }

  const locale = resolveLocale(settings.language);
  const t = getMessages(locale);
  const prevSnapshot = getPrevSnapshot(tweet.id);
  const metrics = computeMetrics(tweet, settings.scoringMode, Date.now(), prevSnapshot);

  applyObsidianDataHooks(article, tweet, metrics, settings.obsidianHooks);

  const showViralNow =
    settings.showViral &&
    tweet.views !== null &&
    tweet.views >= 500 &&
    metrics.viralScore >= settings.viralThreshold;

  const showVideoDlNow = settings.showVideoDownload && tweet.videos.length > 0;

  const showRelNow =
    settings.showMutual &&
    (metrics.relationship === 'mutual' ||
      metrics.relationship === 'follows_you' ||
      (metrics.relationship === 'following' && settings.showFollowingOnly));

  const renderSig = [
    tweet.id,
    locale,
    document.documentElement.dataset.xmTheme ?? 'dark',
    settings.scoringMode,
    tweet.views ?? 'n',
    metrics.viralScore,
    showViralNow ? '1' : '0',
    settings.showViews ? '1' : '0',
    settings.showVelocity ? '1' : '0',
    showRelNow ? metrics.relationship : '0',
    showVideoDlNow ? tweet.videos.length : '0',
    prevSnapshot ? prevSnapshot.views : '0',
  ].join('|');

  if (article.dataset.xmRenderedSig === renderSig) {
    return;
  }

  removeInjectedUI(article);

  const getLatest = () => {
    const latest = getTweetById(tweet.id) ?? tweet;
    return {
      tweet: latest,
      metrics: computeMetrics(latest, settings.scoringMode, Date.now(), getPrevSnapshot(latest.id)),
    };
  };
  const getLocale = () => resolveLocale(settings.language);

  // 1. Author-row badges right after display name (+ verified badge): [Relationship] [ViralScore]
  if (showRelNow || showViralNow) {
    const userNameContainer = article.querySelector<HTMLElement>('[data-testid="User-Name"]');
    if (userNameContainer) {
      const targetRow = (userNameContainer.firstElementChild as HTMLElement | null) ?? userNameContainer;

      if (showRelNow) {
        const badge = document.createElement('span');
        badge.className = 'xm-mutual-badge';
        badge.dataset.rel = metrics.relationship;
        if (metrics.relationship === 'mutual') {
          badge.title = t.mutualTooltip;
          badge.textContent = t.mutual;
        } else if (metrics.relationship === 'follows_you') {
          badge.title = t.followsYouTooltip;
          badge.textContent = t.followsYouShort;
        } else {
          badge.title = t.followingTooltip;
          badge.textContent = t.following;
        }
        targetRow.appendChild(badge);
      }

      if (showViralNow) {
        const viralBtn = document.createElement('button');
        viralBtn.type = 'button';
        viralBtn.className = 'xm-viral-pill';
        viralBtn.dataset.tier = metrics.viralTier;
        viralBtn.setAttribute(
          'aria-label',
          t.viralAria(metrics.viralScore, formatRatio(metrics.breakoutRatio)),
        );
        viralBtn.textContent = String(metrics.viralScore);

        bindHovercardEvents(viralBtn, hovercard, getLatest, getLocale, () => settings.showHovercard);
        targetRow.appendChild(viralBtn);
      }
    }
  }

  // 2. Bottom Action Bar: Views (icon + count) & Hourly Velocity (icon + count)
  // Inserted as equal-width `flex: 1` items right after Like so Reply / RT / Like / Views / Velocity
  // distribute horizontally with identical native X rhythm.
  const showViewsNow = settings.showViews && tweet.views !== null;
  const showVelocityNow = settings.showVelocity && tweet.views !== null;

  if (showViewsNow || showVelocityNow) {
    const barAnchor = findActionBarAnchor(article);
    if (barAnchor) {
      const hasNativeAnalyticsInBar = Boolean(barAnchor.group.querySelector('a[href*="/analytics"]'));
      const nativeStyle = sampleNativeActionStyle(barAnchor.group);
      const newItems: HTMLElement[] = [];

      if (showViewsNow && tweet.views !== null && !hasNativeAnalyticsInBar) {
        const item = document.createElement('div');
        item.className = 'xm-bar-item';
        applyNativeActionStyle(item, nativeStyle);

        const viewsBtn = document.createElement('button');
        viewsBtn.type = 'button';
        viewsBtn.className = 'xm-bar-btn xm-views-trigger';
        const viewsText = formatCompactNumber(tweet.views, locale);
        viewsBtn.setAttribute('aria-label', t.viewsAria(viewsText));

        const countSpan = document.createElement('span');
        countSpan.className = 'xm-bar-count';
        countSpan.textContent = viewsText;

        viewsBtn.append(wrapIconWithHalo(createNativeXViewsSvg()), countSpan);
        bindHovercardEvents(viewsBtn, hovercard, getLatest, getLocale, () => settings.showHovercard);
        item.appendChild(viewsBtn);
        newItems.push(item);
      }

      if (showVelocityNow && tweet.views !== null) {
        const item = document.createElement('div');
        item.className = 'xm-bar-item';
        applyNativeActionStyle(item, nativeStyle);

        const velocityText = `${formatCompactNumber(metrics.viewsPerHour, locale)}/h`;
        const velocityBtn = document.createElement('button');
        velocityBtn.type = 'button';
        velocityBtn.className = 'xm-bar-btn xm-velocity-trigger';
        velocityBtn.setAttribute('aria-label', t.velocityAria(velocityText));

        const countSpan = document.createElement('span');
        countSpan.className = 'xm-bar-count';
        countSpan.textContent = velocityText;

        velocityBtn.append(wrapIconWithHalo(createNativeXVelocitySvg()), countSpan);
        bindHovercardEvents(
          velocityBtn,
          hovercard,
          getLatest,
          getLocale,
          () => settings.showHovercard,
        );
        item.appendChild(velocityBtn);
        newItems.push(item);
      }

      if (newItems.length > 0) {
        if (barAnchor.afterNode) {
          barAnchor.afterNode.after(...newItems);
        } else {
          barAnchor.group.append(...newItems);
        }
      }
    }
  }

  // 3. Video Download icon placed immediately left of Grok (or left of Bookmark/Share if Grok is absent)
  let dlNeedsRetry = false;
  if (showVideoDlNow) {
    const group = article.querySelector<HTMLElement>('div[role="group"]');
    const rightAnchor = group ? findRightClusterAnchor(group) : null;
    if (group && rightAnchor) {
      const nativeStyle = sampleNativeActionStyle(group);
      const refSvg = rightAnchor.refBtn.querySelector<SVGSVGElement>('svg');
      const refSvgRect = refSvg?.getBoundingClientRect();
      const refBtnStyle = getComputedStyle(rightAnchor.refBtn);
      const refSlotStyle = getComputedStyle(rightAnchor.beforeNode);

      const dlWrap = document.createElement('div');
      dlWrap.className = 'xm-dl-item';
      applyNativeActionStyle(dlWrap, nativeStyle);
      if (refSvgRect && refSvgRect.width > 12) {
        dlWrap.style.setProperty('--xm-icon-bar', `${refSvgRect.width}px`);
      }
      dlWrap.style.setProperty('--xm-bar-fg', getComputedStyle(refSvg ?? rightAnchor.refBtn).color);
      dlWrap.style.marginRight = refSlotStyle.marginRight;

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'xm-dl-btn';
      dlBtn.style.minHeight = refBtnStyle.height;
      dlBtn.style.minWidth = refSvgRect && refSvgRect.width > 12 ? `${refSvgRect.width}px` : '18.75px';
      const aria =
        tweet.videos.length > 1
          ? t.downloadVideoMultiAria(tweet.videos.length)
          : t.downloadVideoAria;
      dlBtn.setAttribute('aria-label', aria);
      dlBtn.title = aria;
      dlBtn.appendChild(wrapIconWithHalo(createNativeXDownloadSvg()));

      let feedbackTimer: number | null = null;
      const flashState = (state: 'done' | 'error') => {
        if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
        dlBtn.dataset.state = state;
        dlBtn.title = state === 'done' ? t.downloadStarted : t.downloadFailed;
        dlBtn.replaceChildren(
          wrapIconWithHalo(state === 'done' ? createCheckSvg() : createNativeXDownloadSvg()),
        );
        feedbackTimer = window.setTimeout(() => {
          delete dlBtn.dataset.state;
          dlBtn.title = aria;
          dlBtn.replaceChildren(wrapIconWithHalo(createNativeXDownloadSvg()));
          feedbackTimer = null;
        }, 1600);
      };

      const runDownload = async (video: TweetVideoMedia, idx: number) => {
        dlBtn.dataset.state = 'busy';
        const ok = await triggerVideoDownload(tweet, video, idx);
        flashState(ok ? 'done' : 'error');
      };

      dlBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (tweet.videos.length === 1) {
          const single = tweet.videos[0];
          if (!single) return;
          videoMenu.hide();
          void runDownload(single, 0);
          return;
        }
        if (videoMenu.isOpenFor(dlBtn)) {
          videoMenu.hide();
          return;
        }
        videoMenu.show(
          dlBtn,
          tweet.videos,
          resolveLocale(settings.language),
          (video, idx) => {
            void runDownload(video, idx);
          },
          () => {
            dlBtn.dataset.state = 'busy';
            void (async () => {
              let allOk = true;
              for (let i = 0; i < tweet.videos.length; i++) {
                const video = tweet.videos[i];
                if (!video) continue;
                const ok = await triggerVideoDownload(tweet, video, i);
                if (!ok) allOk = false;
              }
              flashState(allOk ? 'done' : 'error');
            })();
          },
        );
      });

      dlWrap.appendChild(dlBtn);
      rightAnchor.container.insertBefore(dlWrap, rightAnchor.beforeNode);
      // If Bookmark hasn't hydrated yet on Timeline, retry once it mounts so Download sits left of Grok
      if (!group.querySelector('[data-testid="bookmark"], [data-testid="removeBookmark"]')) {
        dlNeedsRetry = true;
      }
    } else {
      dlNeedsRetry = true;
    }
  }

  article.dataset.xmRenderedId = tweet.id;
  if (dlNeedsRetry) {
    article.dataset.xmDlPending = '1';
  } else {
    delete article.dataset.xmDlPending;
    article.dataset.xmRenderedSig = renderSig;
  }
}
