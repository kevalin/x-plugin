import type { LanguagePreference } from './i18n';

export interface AuthorProfile {
  id: string;
  name: string;
  screenName: string;
  avatarUrl: string;
  createdAt: string | null;
  followers: number;
  following: number;
  tweetsCount: number;
  mediaTweetsCount: number;
  isBlueVerified: boolean;
  isFollowing: boolean;
  isFollowedBy: boolean;
  followKnown?: boolean;
  followedByKnown?: boolean;
  bio: string;
}

export type RelationshipState = 'none' | 'mutual' | 'follows_you' | 'following';

export interface TweetVideoMedia {
  id: string;
  kind: 'video' | 'animated_gif';
  url: string;
  width?: number;
  height?: number;
  bitrate?: number;
  durationMs?: number;
}

export interface TweetRecord {
  id: string;
  createdAt: string | null;
  fullText: string;
  views: number | null;
  viewsState: string | null;
  likes: number;
  retweets: number;
  replies: number;
  bookmarks: number;
  quotes: number;
  videos: TweetVideoMedia[];
  author: AuthorProfile;
  capturedAt: number;
}

export type ProjectionStatus = 'insufficient' | 'active' | 'window_passed';
export type ProjectionConfidence = 'low' | 'medium' | 'high';

export interface ViewsProjection {
  status: ProjectionStatus;
  horizonHours: number;
  low: number;
  high: number;
  confidence: ProjectionConfidence;
  measuredSlope: boolean;
}

export interface ViewSnapshot {
  views: number;
  ts: number;
}

export type ViralTier = 'none' | 'notable' | 'hot' | 'breakout';

export type ScoringMode = 'curated' | 'algorithm';

export type QualityGrade = 'S' | 'A' | 'B' | 'C';

export type AuthorSignalCode =
  | { type: 'high_ratio'; ratio: string }
  | { type: 'healthy_ratio'; ratio: string }
  | { type: 'follow_heavy' }
  | { type: 'audience'; followers: number }
  | { type: 'veteran'; years: number }
  | { type: 'new_account' };

export interface AuthorQualityAssessment {
  score: number;
  grade: QualityGrade;
  followerRatio: number;
  accountAgeYears: number | null;
  signals: AuthorSignalCode[];
}

export interface ComputedMetrics {
  scoringMode: ScoringMode;
  viralScore: number;
  viralTier: ViralTier;
  isControversial: boolean;
  engagementRate: number; // percentage, e.g. 2.45
  bookmarkRate: number; // percentage, e.g. 0.85
  breakoutRatio: number; // views / max(followers, 500)
  viewsPerHour: number;
  ageHours: number;
  isMutual: boolean;
  relationship: RelationshipState;
  projection: ViewsProjection;
  authorQuality: AuthorQualityAssessment;
}

export interface UserSettings {
  enabled: boolean;
  language: LanguagePreference;
  scoringMode: ScoringMode;
  showViews: boolean;
  showVelocity: boolean;
  showViral: boolean;
  showMutual: boolean;
  showFollowingOnly: boolean;
  showHovercard: boolean;
  showVideoDownload: boolean;
  markdownComposer: boolean;
  obsidianHooks: boolean;
  viralThreshold: number; // 0-100 minimum score to display inline viral badge
}

export const DEFAULT_SETTINGS: UserSettings = {
  enabled: true,
  language: 'auto',
  scoringMode: 'curated',
  showViews: true,
  showVelocity: true,
  showViral: true,
  showMutual: true,
  showFollowingOnly: false,
  showHovercard: true,
  showVideoDownload: true,
  markdownComposer: false,
  obsidianHooks: true,
  viralThreshold: 55,
};

export const XPLUGIN_MSG_CHANNEL = '__X_PLUGIN_GRAPHQL_V1__';
export const XPLUGIN_DOWNLOAD_VIDEO_MSG = 'xplugin:download-video' as const;

export interface DownloadVideoRequest {
  type: typeof XPLUGIN_DOWNLOAD_VIDEO_MSG;
  url: string;
  filename: string;
}

export interface DownloadVideoResponse {
  ok: boolean;
  downloadId?: number;
  error?: string;
}

export interface XPluginGraphQLMessage {
  channel: typeof XPLUGIN_MSG_CHANNEL;
  endpoint: string;
  tweets: TweetRecord[];
}
