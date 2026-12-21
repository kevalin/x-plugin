import { getMessages, resolveLocale, type ResolvedLocale } from '@/lib/i18n';
import {
  computeMetrics,
  formatCompactNumber,
  formatPercent,
  formatRatio,
} from '@/lib/metrics';
import type { ComputedMetrics, TweetRecord, UserSettings } from '@/lib/types';
import { HOVERCARD_ID, TelemetryHovercard } from './hovercard';

const STATUS_LINK_RE = /\/status\/(\d+)/;

/**
 * Exact native X 4-bar analytics/views SVG path (24x24, rendered at 18.75px).
 */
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
 * Crisp 24x24 velocity trend SVG matching X's exact 2px action-bar geometry.
 */
function createNativeXVelocitySvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('xm-bar-icon');

  const line = document.createElementNS(ns, 'path');
  line.setAttribute('d', 'M3.75 17.25L9.25 11.75L13 15.5L20.25 7.25');
  const arrow = document.createElementNS(ns, 'path');
  arrow.setAttribute('d', 'M14.75 7.25H20.25V12.75');
  svg.append(line, arrow);
  return svg;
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
}

function removeInjectedUI(article: HTMLElement): void {
  article
    .querySelectorAll('.xm-bar-item, .xm-action-slot, .xm-header-metrics, .xm-mutual-badge, .xm-viral-pill')
    .forEach((n) => n.remove());
  delete article.dataset.xmRenderedId;
  delete article.dataset.xmRenderedSig;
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
  getTweetById: (id: string) => TweetRecord | undefined,
): void {
  if (!settings.enabled) {
    removeInjectedUI(article);
    applyObsidianDataHooks(article, tweet, computeMetrics(tweet, settings.scoringMode), false);
    return;
  }

  const locale = resolveLocale(settings.language);
  const t = getMessages(locale);
  const metrics = computeMetrics(tweet, settings.scoringMode);

  applyObsidianDataHooks(article, tweet, metrics, settings.obsidianHooks);

  const showViralNow =
    settings.showViral &&
    tweet.views !== null &&
    tweet.views >= 500 &&
    metrics.viralScore >= settings.viralThreshold;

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
    settings.showMutual && metrics.isMutual ? '1' : '0',
  ].join('|');

  if (article.dataset.xmRenderedSig === renderSig) {
    return;
  }

  removeInjectedUI(article);

  const getLatest = () => {
    const latest = getTweetById(tweet.id) ?? tweet;
    return { tweet: latest, metrics: computeMetrics(latest, settings.scoringMode) };
  };
  const getLocale = () => resolveLocale(settings.language);

  // 1. Author-row badges right after display name (+ verified badge): [Mutual] [ViralScore]
  const showMutualNow = settings.showMutual && metrics.isMutual;
  if (showMutualNow || showViralNow) {
    const userNameContainer = article.querySelector<HTMLElement>('[data-testid="User-Name"]');
    if (userNameContainer) {
      const targetRow = (userNameContainer.firstElementChild as HTMLElement | null) ?? userNameContainer;

      if (showMutualNow) {
        const badge = document.createElement('span');
        badge.className = 'xm-mutual-badge';
        badge.title = t.mutualTooltip;
        badge.textContent = t.mutual;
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
        viewsBtn.setAttribute('aria-label', t.viewsAria(tweet.views.toLocaleString('en-US')));

        const countSpan = document.createElement('span');
        countSpan.className = 'xm-bar-count';
        countSpan.textContent = formatCompactNumber(tweet.views, locale);

        viewsBtn.append(createNativeXViewsSvg(), countSpan);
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

        velocityBtn.append(createNativeXVelocitySvg(), countSpan);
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

  article.dataset.xmRenderedId = tweet.id;
  article.dataset.xmRenderedSig = renderSig;
}
