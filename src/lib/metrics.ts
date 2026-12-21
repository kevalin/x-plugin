import type { ResolvedLocale } from './i18n';
import type {
  AuthorProfile,
  AuthorQualityAssessment,
  AuthorSignalCode,
  ComputedMetrics,
  QualityGrade,
  ScoringMode,
  TweetRecord,
  ViralTier,
} from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Matches X's native compact number formatting:
 * - en: 999 -> "999", 1,234 -> "1.2K", 67,361 -> "67.3K", 1,500,000 -> "1.5M"
 * - zh: 9,999 -> "9,999", 12,345 -> "1.2万", 67,361 -> "6.7万", 120,000,000 -> "1.2亿"
 */
export function formatCompactNumber(value: number, locale: ResolvedLocale = 'en'): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  const rounded = Math.round(value);

  if (locale === 'zh') {
    if (rounded < 10_000) return rounded.toLocaleString('en-US');
    if (rounded < 100_000_000) {
      const wan = rounded / 10_000;
      return `${wan < 1000 ? wan.toFixed(1).replace(/\.0$/, '') : Math.round(wan)}万`;
    }
    return `${(rounded / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿`;
  }

  if (rounded < 1000) return String(rounded);
  if (rounded < 10_000) return `${(rounded / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  if (rounded < 1_000_000) {
    return `${(rounded / 1000).toFixed(rounded < 100_000 ? 1 : 0).replace(/\.0$/, '')}K`;
  }
  if (rounded < 1_000_000_000) return `${(rounded / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return `${(rounded / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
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

export function computeMetrics(
  tweet: TweetRecord,
  scoringMode: ScoringMode = 'curated',
  nowMs = Date.now(),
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
    authorQuality: assessAuthorQuality(tweet.author, nowMs),
  };
}
