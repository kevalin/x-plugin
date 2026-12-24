import type { ResolvedLocale } from './i18n';
import type {
  AuthorProfile,
  AuthorQualityAssessment,
  AuthorSignalCode,
  ComputedMetrics,
  ProjectionConfidence,
  QualityGrade,
  RelationshipState,
  ScoringMode,
  TweetRecord,
  ViewsProjection,
  ViewSnapshot,
  ViralTier,
} from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Unified compact number formatting across action bar, hovercard, and popup:
 * - 0–999: raw integer (e.g. "999")
 * - 1,000–9,999: compact K in BOTH locales (e.g. "1K", "2.7K") to keep UI tight
 * - en >= 10,000: "12.3K", "334K", "1.5M", "1.2B"
 * - zh >= 10,000: "1.2万", "33.4万", "1.2亿"
 */
export function formatCompactNumber(value: number, locale: ResolvedLocale = 'en'): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  const rounded = Math.round(value);

  if (rounded < 1000) return String(rounded);
  if (rounded < 10_000) {
    return `${(rounded / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }

  if (locale === 'zh') {
    if (rounded < 100_000_000) {
      const wan = rounded / 10_000;
      return `${wan < 1000 ? wan.toFixed(1).replace(/\.0$/, '') : Math.round(wan)}万`;
    }
    return `${(rounded / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿`;
  }

  if (rounded < 1_000_000) {
    return `${(rounded / 1000).toFixed(rounded < 100_000 ? 1 : 0).replace(/\.0$/, '')}K`;
  }
  if (rounded < 1_000_000_000) return `${(rounded / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return `${(rounded / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
}

export function formatDurationMs(durationMs?: number): string | null {
  if (!durationMs || !Number.isFinite(durationMs) || durationMs <= 0) return null;
  const totalSec = Math.max(1, Math.round(durationMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  if (value < 0.1) return `${value.toFixed(2)}%`;
  if (value < 10) return `${value.toFixed(1)}%`;
  return `${Math.round(value)}%`;
}

export function formatRatio(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0x';
  if (value < 10) return `${value.toFixed(1)}x`;
  if (value >= 1000) return `${formatCompactNumber(value, 'en')}x`;
  return `${Math.round(value)}x`;
}

export function formatAgeHours(ageHours: number, locale: ResolvedLocale = 'en'): string {
  if (ageHours < 1) {
    const mins = Math.max(1, Math.round(ageHours * 60));
    return locale === 'zh' ? `${mins}分钟` : `${mins}m`;
  }
  if (ageHours < 48) {
    const hrs = ageHours.toFixed(1).replace(/\.0$/, '');
    return locale === 'zh' ? `${hrs}小时` : `${hrs}h`;
  }
  const days = Math.round(ageHours / 24);
  return locale === 'zh' ? `${days}天` : `${days}d`;
}

function parseTwitterDateMs(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const ts = Date.parse(dateStr);
  return Number.isNaN(ts) ? null : ts;
}

export function assessAuthorQuality(author: AuthorProfile, nowMs = Date.now()): AuthorQualityAssessment {
  const followers = Math.max(0, author.followers);
  const following = Math.max(0, author.following);
  const followerRatio = following > 0 ? followers / following : followers > 0 ? followers : 0;

  const createdMs = parseTwitterDateMs(author.createdAt);
  const accountAgeYears =
    createdMs !== null ? Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60 * 24 * 365.25)) : null;

  let score = 20;
  const signals: AuthorSignalCode[] = [];

  if (followerRatio >= 10) {
    score += 30;
    signals.push({ type: 'high_ratio', ratio: formatRatio(followerRatio) });
  } else if (followerRatio >= 3) {
    score += 22;
    signals.push({ type: 'healthy_ratio', ratio: formatRatio(followerRatio) });
  } else if (followerRatio >= 1.2) {
    score += 12;
  } else if (following > 1500 && followerRatio < 0.6) {
    score -= 10;
    signals.push({ type: 'follow_heavy' });
  }

  const scalePts = clamp(Math.log10(Math.max(followers, 10)) * 4.5 - 4.5, 0, 22);
  score += scalePts;
  if (followers >= 50_000) {
    signals.push({ type: 'audience', followers });
  }

  if (accountAgeYears !== null) {
    if (accountAgeYears >= 5) {
      score += 16;
      signals.push({ type: 'veteran', years: Math.floor(accountAgeYears) });
    } else if (accountAgeYears >= 2) {
      score += 11;
    } else if (accountAgeYears >= 0.5) {
      score += 5;
    } else {
      score -= 6;
      signals.push({ type: 'new_account' });
    }
  }

  if (author.isBlueVerified) {
    score += 5;
  }
  if (author.bio.trim().length >= 24) {
    score += 4;
  }
  if (author.tweetsCount >= 200) {
    score += 3;
  }

  const finalScore = Math.round(clamp(score, 0, 100));
  let grade: QualityGrade = 'C';
  if (finalScore >= 82) grade = 'S';
  else if (finalScore >= 66) grade = 'A';
  else if (finalScore >= 46) grade = 'B';

  return {
    score: finalScore,
    grade,
    followerRatio,
    accountAgeYears,
    signals: signals.slice(0, 3),
  };
}

const PROJECTION_HORIZON_HOURS = 48;

/**
 * Estimates a realistic 48h cumulative views RANGE anchored to X's 48h For-You cutoff window.
 * Uses a power-law cumulative curve C(t) = (t / 48)^alpha where higher engagement momentum
 * corresponds to a longer algorithmic distribution tail (higher alpha).
 *
 * When a previous in-session snapshot exists (>= 2 min older), blends in the measured
 * Δviews/Δt slope and bumps confidence.
 */
export function computeViewsProjection(
  views: number,
  ageHours: number,
  viralScore: number,
  prevSnapshot: ViewSnapshot | undefined,
  nowMs: number,
): ViewsProjection {
  if (views < 100 || ageHours < 0.5) {
    return {
      status: 'insufficient',
      horizonHours: PROJECTION_HORIZON_HOURS,
      low: views,
      high: views,
      confidence: 'low',
      measuredSlope: false,
    };
  }

  if (ageHours >= PROJECTION_HORIZON_HOURS) {
    return {
      status: 'window_passed',
      horizonHours: PROJECTION_HORIZON_HOURS,
      low: views,
      high: views,
      confidence: 'high',
      measuredSlope: false,
    };
  }

  const ratio = ageHours / PROJECTION_HORIZON_HOURS;
  const momentum = clamp((viralScore - 35) / 55, 0, 1);

  // Empirical cumulative-fraction exponents anchored at 48h
  const alphaLow = 0.24 + 0.16 * momentum;
  const alphaHigh = 0.36 + 0.24 * momentum;

  const capMult = Math.min(18, 2 + (PROJECTION_HORIZON_HOURS - ageHours) * 0.35);
  let projLow = Math.min(views * capMult, views / Math.pow(ratio, alphaLow));
  let projHigh = Math.min(views * capMult * 1.35, views / Math.pow(ratio, alphaHigh));

  // Optional real-time slope blending when the user sees the same post a second time
  let measuredSlope = false;
  if (prevSnapshot && nowMs > prevSnapshot.ts) {
    const dtHours = (nowMs - prevSnapshot.ts) / (1000 * 60 * 60);
    const dv = views - prevSnapshot.views;
    if (dtHours >= 1 / 30 && dv >= 0) {
      measuredSlope = true;
      const instRate = dv / dtHours;
      const remaining = PROJECTION_HORIZON_HOURS - ageHours;
      // Exponentially decaying remaining gain integrated over remaining window
      const decayLow = 0.32 - 0.12 * momentum; // faster decay
      const decayHigh = 0.16 - 0.06 * momentum; // slower decay
      const gainLow = (instRate / decayLow) * (1 - Math.exp(-decayLow * remaining));
      const gainHigh = (instRate / decayHigh) * (1 - Math.exp(-decayHigh * remaining));

      const slopeLow = Math.min(views * capMult, views + gainLow);
      const slopeHigh = Math.min(views * capMult * 1.35, views + gainHigh);

      // Blend 55% live measured slope + 45% structural power-law baseline
      projLow = slopeLow * 0.55 + projLow * 0.45;
      projHigh = slopeHigh * 0.55 + projHigh * 0.45;
    }
  }

  let confidence: ProjectionConfidence = 'low';
  if (ageHours >= 18 || (ageHours >= 6 && measuredSlope)) {
    confidence = 'high';
  } else if (ageHours >= 4 || (ageHours >= 1.5 && measuredSlope)) {
    confidence = 'medium';
  }

  const low = Math.max(Math.round(views), Math.round(projLow));
  const high = Math.max(low, Math.round(projHigh));

  return {
    status: 'active',
    horizonHours: PROJECTION_HORIZON_HOURS,
    low,
    high,
    confidence,
    measuredSlope,
  };
}

export function getRelationshipState(author: AuthorProfile): RelationshipState {
  if (author.isFollowing && author.isFollowedBy) return 'mutual';
  if (author.isFollowedBy && author.followKnown !== false && !author.isFollowing) {
    return 'follows_you';
  }
  if (author.isFollowing && author.followedByKnown === true && !author.isFollowedBy) {
    return 'following';
  }
  return 'none';
}

export function computeMetrics(
  tweet: TweetRecord,
  scoringMode: ScoringMode = 'curated',
  nowMs = Date.now(),
  prevSnapshot?: ViewSnapshot,
): ComputedMetrics {
  const views = tweet.views ?? 0;
  const createdMs = parseTwitterDateMs(tweet.createdAt);
  const ageHours = createdMs !== null ? Math.max(0.25, (nowMs - createdMs) / (1000 * 60 * 60)) : 24;

  const bookmarkRate = views > 0 ? (tweet.bookmarks / views) * 100 : 0;
  const breakoutRatio = views > 0 ? views / Math.max(tweet.author.followers, 500) : 0;
  const viewsPerHour = views > 0 ? views / ageHours : 0;

  // Detect ratio / controversial threads (high replies relative to likes, low bookmark endorsement)
  const isControversial =
    tweet.replies >= 15 &&
    tweet.replies > tweet.likes * 1.1 &&
    tweet.bookmarks < Math.max(tweet.likes * 0.25, 10);

  // Small-sample dampening so brand-new low-view posts don't spike artificially
  const sampleConfidence = views <= 0 ? 0 : clamp(Math.log10(Math.max(views, 10)) / 3.2, 0.15, 1);

  let engagementRate = 0;
  let rawScore = 0;

  if (scoringMode === 'algorithm') {
    // Mirrors X open-source Heavy Ranker relative engagement weights:
    // Like=1, Retweet=2, Bookmark=4, Quote=5, Reply=6 + heavy emphasis on velocity
    const algoWeighted =
      tweet.likes * 1 +
      tweet.retweets * 2 +
      tweet.bookmarks * 4 +
      tweet.quotes * 5 +
      tweet.replies * 6;

    engagementRate = views > 0 ? (algoWeighted / views) * 100 : 0;

    const engPts = clamp(Math.log10(1 + engagementRate * 0.9) * 34, 0, 44);
    const velocityPts = clamp(Math.log10(1 + viewsPerHour / 120) * 14, 0, 26);
    const breakoutPts = clamp(Math.log10(1 + breakoutRatio) * 18, 0, 22);
    const convoRate = views > 0 ? ((tweet.replies + tweet.quotes) / views) * 100 : 0;
    const convoPts = clamp(Math.log10(1 + convoRate * 5) * 8, 0, 8);

    rawScore = (engPts + velocityPts + breakoutPts + convoPts) * sampleConfidence;
  } else {
    // Curated high-signal mode: emphasizes bookmarks, quote/RT sharing & breakout while dampening rage-bait
    const curatedWeighted =
      tweet.likes * 1 +
      tweet.retweets * 2.5 +
      tweet.bookmarks * 4 +
      tweet.quotes * 3.5 +
      tweet.replies * 0.6;

    engagementRate = views > 0 ? (curatedWeighted / views) * 100 : 0;

    const breakoutPts = clamp(Math.log10(1 + breakoutRatio) * 28, 0, 36);
    const engPts = clamp(Math.log10(1 + engagementRate * 1.4) * 26, 0, 32);
    const bookmarkPts = clamp(Math.log10(1 + bookmarkRate * 4.5) * 20, 0, 22);
    const velocityPts = clamp(Math.log10(1 + viewsPerHour / 250) * 8, 0, 10);

    const ratioMultiplier = isControversial ? 0.7 : 1;
    rawScore = (breakoutPts + engPts + bookmarkPts + velocityPts) * sampleConfidence * ratioMultiplier;
  }

  const viralScore = Math.round(clamp(rawScore, 0, 100));

  let viralTier: ViralTier = 'none';
  if (views >= 500) {
    if (viralScore >= 80) viralTier = 'breakout';
    else if (viralScore >= 65) viralTier = 'hot';
    else if (viralScore >= 50) viralTier = 'notable';
  }

  return {
    scoringMode,
    viralScore,
    viralTier,
    isControversial,
    engagementRate,
    bookmarkRate,
    breakoutRatio,
    viewsPerHour,
    ageHours,
    isMutual: Boolean(tweet.author.isFollowing && tweet.author.isFollowedBy),
    relationship: getRelationshipState(tweet.author),
    projection: computeViewsProjection(views, ageHours, viralScore, prevSnapshot, nowMs),
    authorQuality: assessAuthorQuality(tweet.author, nowMs),
  };
}
