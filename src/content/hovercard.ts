import { getMessages, type Messages, type ResolvedLocale } from '@/lib/i18n';
import {
  formatAgeHours,
  formatCompactNumber,
  formatPercent,
  formatRatio,
} from '@/lib/metrics';
import type { AuthorSignalCode, ComputedMetrics, TweetRecord, ViralTier } from '@/lib/types';

export const HOVERCARD_ID = 'xm-hovercard';

let supportsDisplayTransitionCache: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

function tierLabel(tier: ViralTier, t: Messages): string {
  switch (tier) {
    case 'breakout':
      return t.tierBreakout;
    case 'hot':
      return t.tierHot;
    case 'notable':
      return t.tierNotable;
    default:
      return t.tierBaseline;
  }
}

function relationshipLabel(tweet: TweetRecord, t: Messages): string | null {
  if (tweet.author.isFollowing && tweet.author.isFollowedBy) return t.mutual;
  if (tweet.author.isFollowedBy) return t.followsYou;
  if (tweet.author.isFollowing) return t.following;
  return null;
}

function formatAuthorSignal(signal: AuthorSignalCode, locale: ResolvedLocale, t: Messages): string {
  switch (signal.type) {
    case 'high_ratio':
      return t.signalHighRatio(signal.ratio);
    case 'healthy_ratio':
      return t.signalHealthyRatio(signal.ratio);
    case 'follow_heavy':
      return t.signalFollowHeavy;
    case 'audience':
      return t.signalAudience(formatCompactNumber(signal.followers, locale));
    case 'veteran':
      return t.signalVeteran(signal.years);
    case 'new_account':
      return t.signalNewAccount;
  }
}

function el(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class TelemetryHovercard {
  private card: HTMLDivElement | null = null;
  private showTimer: number | null = null;
  private hideTimer: number | null = null;
  private isHovered = false;
  private activeTrigger: HTMLElement | null = null;
  private supportsNativePopover = Object.hasOwn(HTMLElement.prototype, 'popover');

  private ensureCard(): HTMLDivElement {
    if (this.card && this.card.isConnected) return this.card;

    const existing = document.getElementById(HOVERCARD_ID) as HTMLDivElement | null;
    if (existing) {
      this.card = existing;
      return existing;
    }

    const card = document.createElement('div');
    card.id = HOVERCARD_ID;
    card.setAttribute('role', 'tooltip');
    card.setAttribute('popover', 'manual');

    card.addEventListener('mouseenter', () => {
      this.isHovered = true;
      this.clearHideTimer();
    });

    card.addEventListener('mouseleave', () => {
      this.isHovered = false;
      this.scheduleHide(110);
    });

    document.body.appendChild(card);
    this.card = card;
    return card;
  }

  private clearShowTimer(): void {
    if (this.showTimer !== null) {
      window.clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  private clearHideTimer(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  public scheduleShow(
    trigger: HTMLElement,
    tweet: TweetRecord,
    metrics: ComputedMetrics,
    locale: ResolvedLocale,
  ): void {
    this.clearHideTimer();
    this.clearShowTimer();

    const isAlreadyOpen = this.isOpen();
    const delay = isAlreadyOpen ? 40 : 180;

    this.showTimer = window.setTimeout(() => {
      this.showTimer = null;
      this.showNow(trigger, tweet, metrics, locale);
    }, delay);
  }

  public scheduleHide(delay = 140): void {
    this.clearShowTimer();
    this.clearHideTimer();

    this.hideTimer = window.setTimeout(() => {
      this.hideTimer = null;
      if (!this.isHovered) {
        void this.hideNow();
      }
    }, delay);
  }

  private isOpen(): boolean {
    if (!this.card) return false;
    if (this.supportsNativePopover) {
      return this.card.matches(':popover-open');
    }
    return this.card.classList.contains(':popover-open');
  }

  private renderContent(
    card: HTMLDivElement,
    tweet: TweetRecord,
    metrics: ComputedMetrics,
    locale: ResolvedLocale,
  ): void {
    const t = getMessages(locale);
    card.replaceChildren();

    // Group 1: Hero Viral Score header (strong typographic contrast, zero pill soup)
    const header = el('div', 'xm-hc-header');
    const scoreBlock = el('div', 'xm-hc-hero');

    const scoreNum = el('span', 'xm-hc-hero-num', String(metrics.viralScore));
    scoreNum.dataset.tier = metrics.viralTier;

    const scoreMeta = el('div', 'xm-hc-hero-meta');
    const titleRow = el('div', 'xm-hc-hero-title-row');
    titleRow.append(el('span', 'xm-hc-tier', tierLabel(metrics.viralTier, t)));
    if (metrics.isControversial) {
      titleRow.append(el('span', 'xm-hc-ratio', t.ratioBadge));
    }

    const modeName = metrics.scoringMode === 'algorithm' ? t.modeAlgoShort : t.modeCuratedShort;
    const subRow = el(
      'span',
      'xm-hc-meta',
      `${modeName} · ${formatAgeHours(metrics.ageHours, locale)} · ${formatCompactNumber(metrics.viewsPerHour, locale)}/h`,
    );

    scoreMeta.append(titleRow, subRow);
    scoreBlock.append(scoreNum, scoreMeta);
    header.append(scoreBlock);

    // Group 2: Borderless whitespace 2x2 metrics grid (CRAP Proximity + Alignment)
    const grid = el('div', 'xm-hc-grid');

    const viewsCell = el('div', 'xm-hc-cell');
    viewsCell.append(
      el('span', 'xm-hc-label', t.impressions),
      el('span', 'xm-hc-val', tweet.views !== null ? formatCompactNumber(tweet.views, locale) : '—'),
      el(
        'span',
        'xm-hc-sub',
        `${formatCompactNumber(tweet.likes, locale)} ${t.likesUnit} · ${formatCompactNumber(tweet.retweets, locale)} ${t.retweetsUnit}`,
      ),
    );

    const breakoutCell = el('div', 'xm-hc-cell');
    breakoutCell.append(
      el('span', 'xm-hc-label', t.breakoutRatio),
      el('span', 'xm-hc-val', formatRatio(metrics.breakoutRatio)),
      el('span', 'xm-hc-sub', t.breakoutSub),
    );

    const engCell = el('div', 'xm-hc-cell');
    engCell.append(
      el('span', 'xm-hc-label', t.weightedEng),
      el('span', 'xm-hc-val', formatPercent(metrics.engagementRate)),
      el(
        'span',
        'xm-hc-sub',
        `${formatCompactNumber(tweet.replies, locale)} ${t.repliesUnit} · ${formatCompactNumber(tweet.quotes, locale)} ${t.quotesUnit}`,
      ),
    );

    const bmCell = el('div', 'xm-hc-cell');
    bmCell.append(
      el('span', 'xm-hc-label', t.bookmarkRate),
      el('span', 'xm-hc-val', formatPercent(metrics.bookmarkRate)),
      el('span', 'xm-hc-sub', `${formatCompactNumber(tweet.bookmarks, locale)} ${t.bookmarksUnit}`),
    );

    grid.append(viewsCell, breakoutCell, engCell, bmCell);

    // Group 2b: Honest 48h views projection strip anchored to X's 48h recommendation window
    const proj = metrics.projection;
    const projStrip = el('div', 'xm-hc-proj');
    const projLeft = el('div', 'xm-hc-proj-left');
    projLeft.append(el('span', 'xm-hc-proj-label', t.projectionLabel(proj.horizonHours)));

    if (proj.status === 'active') {
      const confLabel =
        proj.confidence === 'high'
          ? t.projectionConfHigh
          : proj.confidence === 'medium'
            ? t.projectionConfMed
            : t.projectionConfLow;
      const tagText = proj.measuredSlope
        ? `${t.projectionLiveSlopeTag} · ${confLabel}`
        : `${t.projectionEstTag} · ${confLabel}`;
      const tag = el('span', 'xm-hc-proj-tag', tagText);
      tag.dataset.conf = proj.confidence;
      if (proj.measuredSlope) tag.dataset.live = 'true';
      projLeft.append(tag);
    }

    const projValText =
      proj.status === 'insufficient'
        ? t.projectionInsufficient
        : proj.status === 'window_passed'
          ? t.projectionWindowPassed(proj.horizonHours)
          : `${formatCompactNumber(proj.low, locale)} – ${formatCompactNumber(proj.high, locale)}`;
    const projVal = el('span', 'xm-hc-proj-val', projValText);
    if (proj.status !== 'active') projVal.dataset.muted = 'true';

    projStrip.append(projLeft, projVal);

    // Group 3: Quiet Author Footer (single hairline separation, clean typographic summary)
    const authorBox = el('div', 'xm-hc-author');
    const authorTop = el('div', 'xm-hc-author-top');
    const handle = el('span', 'xm-hc-handle', `@${tweet.author.screenName || 'unknown'}`);

    const badges = el('div', 'xm-hc-badges');
    const rel = relationshipLabel(tweet, t);
    if (rel) {
      badges.append(el('span', 'xm-hc-rel', rel));
    }
    const grade = el(
      'span',
      'xm-hc-grade',
      `${metrics.authorQuality.grade} · ${metrics.authorQuality.score}`,
    );
    grade.dataset.grade = metrics.authorQuality.grade;
    badges.append(grade);

    authorTop.append(handle, badges);

    const ageStr =
      metrics.authorQuality.accountAgeYears !== null
        ? metrics.authorQuality.accountAgeYears >= 1
          ? t.accountAgeYears(Math.floor(metrics.authorQuality.accountAgeYears))
          : t.accountAgeUnderYear
        : t.accountAgeNA;

    const statsLine = el(
      'div',
      'xm-hc-author-stats',
      `${formatCompactNumber(tweet.author.followers, locale)} ${t.followersUnit} · ${formatCompactNumber(tweet.author.following, locale)} ${t.followingUnit} · ${ageStr}`,
    );

    authorBox.append(authorTop, statsLine);

    // Omit age-based signals here since account age is already displayed in statsLine
    const nonRedundantSignals = metrics.authorQuality.signals.filter(
      (sig) => sig.type !== 'veteran' && sig.type !== 'new_account',
    );
    if (nonRedundantSignals.length > 0) {
      const signalsText = nonRedundantSignals
        .map((sig) => formatAuthorSignal(sig, locale, t))
        .join(' · ');
      authorBox.append(el('div', 'xm-hc-signals-line', signalsText));
    }

    card.append(header, grid, projStrip, authorBox);
  }

  private positionCard(card: HTMLDivElement, trigger: HTMLElement): void {
    const rect = trigger.getBoundingClientRect();
    const cardWidth = 280;
    const estimatedHeight = card.offsetHeight || 240;
    const margin = 12;

    let left = rect.left;
    if (left + cardWidth > window.innerWidth - margin) {
      left = window.innerWidth - cardWidth - margin;
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    let top = rect.bottom + 8;
    if (spaceBelow < estimatedHeight + margin && rect.top > estimatedHeight + margin) {
      top = rect.top - estimatedHeight - 8;
    }

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(Math.max(margin, top))}px`;
  }

  private showNow(
    trigger: HTMLElement,
    tweet: TweetRecord,
    metrics: ComputedMetrics,
    locale: ResolvedLocale,
  ): void {
    if (!trigger.isConnected) return;
    const card = this.ensureCard();
    card.removeAttribute('data-closing');
    this.activeTrigger = trigger;
    this.renderContent(card, tweet, metrics, locale);

    if (this.supportsNativePopover) {
      if (!card.matches(':popover-open')) {
        card.showPopover();
      }
    } else {
      card.classList.add(':popover-open');
    }

    this.positionCard(card, trigger);
  }

  public async hideNow(): Promise<void> {
    this.clearShowTimer();
    this.clearHideTimer();
    const card = this.card;
    if (!card || !this.isOpen()) return;

    if (!supportsTopLayerExit()) {
      card.setAttribute('data-closing', '');
      const animations = card.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 260)),
        ]);
      }
      if (!card.hasAttribute('data-closing')) return;
      card.removeAttribute('data-closing');
    }

    if (this.supportsNativePopover) {
      if (card.matches(':popover-open')) {
        card.hidePopover();
      }
    } else {
      card.classList.remove(':popover-open');
    }
    this.activeTrigger = null;
  }

  public destroy(): void {
    this.clearShowTimer();
    this.clearHideTimer();
    if (this.card) {
      this.card.remove();
      this.card = null;
    }
    this.activeTrigger = null;
  }

  public getActiveTrigger(): HTMLElement | null {
    return this.activeTrigger;
  }
}
