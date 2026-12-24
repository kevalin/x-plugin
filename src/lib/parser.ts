import type { AuthorProfile, TweetRecord, TweetVideoMedia } from './types';

type UnknownObj = Record<string, unknown>;

function asObj(val: unknown): UnknownObj | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val) ? (val as UnknownObj) : null;
}

function asStr(val: unknown): string | null {
  return typeof val === 'string' ? val : null;
}

function asNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asBool(val: unknown): boolean {
  return val === true;
}

/**
 * Extracts AuthorProfile supporting BOTH X's 2026 modular user schema
 * (core / relationship_perspectives / relationship_counts / tweet_counts / profile_bio)
 * and legacy schema fallback (user.legacy.*).
 */
function parseAuthor(userNode: UnknownObj | null): AuthorProfile {
  if (!userNode) {
    return {
      id: '',
      name: '',
      screenName: '',
      avatarUrl: '',
      createdAt: null,
      followers: 0,
      following: 0,
      tweetsCount: 0,
      mediaTweetsCount: 0,
      isBlueVerified: false,
      isFollowing: false,
      isFollowedBy: false,
      followKnown: false,
      followedByKnown: false,
      bio: '',
    };
  }

  const core = asObj(userNode.core);
  const avatar = asObj(userNode.avatar);
  const legacy = asObj(userNode.legacy);
  const relPerspectives = asObj(userNode.relationship_perspectives);
  const relCounts = asObj(userNode.relationship_counts);
  const tweetCounts = asObj(userNode.tweet_counts);
  const profileBio = asObj(userNode.profile_bio);

  const id = asStr(userNode.rest_id) ?? asStr(userNode.id) ?? '';
  const name = asStr(core?.name) ?? asStr(legacy?.name) ?? '';
  const screenName = asStr(core?.screen_name) ?? asStr(legacy?.screen_name) ?? '';
  const rawAvatar =
    asStr(avatar?.image_url) ??
    asStr(legacy?.profile_image_url_https) ??
    asStr(legacy?.profile_image_url) ??
    '';
  const avatarUrl = rawAvatar.replace('_normal.', '_bigger.');
  const createdAt = asStr(core?.created_at) ?? asStr(legacy?.created_at) ?? null;

  const followers =
    relCounts?.followers !== undefined
      ? asNum(relCounts.followers)
      : asNum(legacy?.followers_count);
  const following =
    relCounts?.following !== undefined
      ? asNum(relCounts.following)
      : asNum(legacy?.friends_count);

  const tweetsCount =
    tweetCounts?.tweets !== undefined ? asNum(tweetCounts.tweets) : asNum(legacy?.statuses_count);
  const mediaTweetsCount =
    tweetCounts?.media_tweets !== undefined
      ? asNum(tweetCounts.media_tweets)
      : asNum(legacy?.media_count);

  const followKnown =
    relPerspectives?.following !== undefined || legacy?.following !== undefined;
  const followedByKnown =
    relPerspectives?.followed_by !== undefined || legacy?.followed_by !== undefined;
  const isFollowing =
    relPerspectives?.following !== undefined
      ? asBool(relPerspectives.following)
      : asBool(legacy?.following);
  const isFollowedBy =
    relPerspectives?.followed_by !== undefined
      ? asBool(relPerspectives.followed_by)
      : asBool(legacy?.followed_by);

  const bio = asStr(profileBio?.description) ?? asStr(legacy?.description) ?? '';

  return {
    id,
    name,
    screenName,
    avatarUrl,
    createdAt,
    followers,
    following,
    tweetsCount,
    mediaTweetsCount,
    isBlueVerified: asBool(userNode.is_blue_verified),
    isFollowing,
    isFollowedBy,
    followKnown,
    followedByKnown,
    bio,
  };
}

/**
 * Extracts direct MP4 video / animated_gif variants from legacy.extended_entities.media.
 * Skips HLS-only (.m3u8) streams because they cannot be saved cleanly without an external muxer.
 */
function parseTweetVideos(node: UnknownObj, legacy: UnknownObj | null): TweetVideoMedia[] {
  const extended = asObj(legacy?.extended_entities) ?? asObj(node.extended_entities);
  const mediaList = extended?.media;
  if (!Array.isArray(mediaList) || mediaList.length === 0) return [];

  const seen = new Set<string>();
  const videos: TweetVideoMedia[] = [];

  for (const item of mediaList) {
    const media = asObj(item);
    if (!media) continue;
    const type = asStr(media.type);
    if (type !== 'video' && type !== 'animated_gif') continue;

    const videoInfo = asObj(media.video_info);
    const variants = videoInfo?.variants;
    if (!Array.isArray(variants) || variants.length === 0) continue;

    let bestUrl: string | null = null;
    let bestBitrate = -1;

    for (const v of variants) {
      const variant = asObj(v);
      if (!variant) continue;
      if (asStr(variant.content_type) !== 'video/mp4') continue;
      const url = asStr(variant.url);
      if (!url || !url.startsWith('https://')) continue;
      const bitrate = asNum(variant.bitrate, 0);
      if (bitrate > bestBitrate) {
        bestBitrate = bitrate;
        bestUrl = url;
      }
    }

    if (!bestUrl) continue;
    const id = asStr(media.id_str) ?? bestUrl;
    if (seen.has(id)) continue;
    seen.add(id);

    const origInfo = asObj(media.original_info);
    const width = origInfo?.width !== undefined ? asNum(origInfo.width, 0) : 0;
    const height = origInfo?.height !== undefined ? asNum(origInfo.height, 0) : 0;
    const durationMs =
      videoInfo?.duration_millis !== undefined ? asNum(videoInfo.duration_millis, 0) : 0;

    videos.push({
      id,
      kind: type,
      url: bestUrl,
      ...(width > 0 ? { width } : {}),
      ...(height > 0 ? { height } : {}),
      ...(bestBitrate >= 0 ? { bitrate: bestBitrate } : {}),
      ...(durationMs > 0 ? { durationMs } : {}),
    });
  }

  return videos;
}

function parseSingleTweetNode(rawNode: UnknownObj, nowMs: number): TweetRecord | null {
  let node: UnknownObj | null = rawNode;
  if (node.__typename === 'TweetWithVisibilityResults') {
    node = asObj(node.tweet);
  }
  if (!node || node.__typename !== 'Tweet') return null;

  const restId = asStr(node.rest_id);
  if (!restId) return null;

  const legacy = asObj(node.legacy);
  const viewsObj = asObj(node.views);
  const viewsCountRaw = viewsObj?.count;
  const views =
    viewsCountRaw !== undefined && viewsCountRaw !== null ? asNum(viewsCountRaw, -1) : null;

  const core = asObj(node.core);
  const userResults = asObj(core?.user_results);
  const userResult = asObj(userResults?.result);
  const author = parseAuthor(userResult);

  // Also check note_tweet for long-form posts
  const noteTweet = asObj(asObj(asObj(node.note_tweet)?.note_tweet_results)?.result);
  const fullText = asStr(noteTweet?.text) ?? asStr(legacy?.full_text) ?? '';

  // Prefer the tweet's own MP4 videos; if it has none and quotes a video tweet, surface those
  let videos = parseTweetVideos(node, legacy);
  if (videos.length === 0) {
    const rawQuoted = asObj(asObj(node.quoted_status_result)?.result);
    const quotedNode =
      rawQuoted?.__typename === 'TweetWithVisibilityResults'
        ? asObj(rawQuoted.tweet)
        : rawQuoted;
    if (quotedNode) {
      videos = parseTweetVideos(quotedNode, asObj(quotedNode.legacy));
    }
  }

  return {
    id: restId,
    createdAt: asStr(legacy?.created_at) ?? null,
    fullText,
    views: views !== null && views >= 0 ? views : null,
    viewsState: asStr(viewsObj?.state) ?? null,
    likes: asNum(legacy?.favorite_count),
    retweets: asNum(legacy?.retweet_count),
    replies: asNum(legacy?.reply_count),
    bookmarks: asNum(legacy?.bookmark_count),
    quotes: asNum(legacy?.quote_count),
    videos,
    author,
    capturedAt: nowMs,
  };
}

/**
 * Recursively walks any X GraphQL response (HomeTimeline, HomeLatestTimeline,
 * UserTweets, TweetDetail, SearchTimeline, Bookmarks, ListLatestTweetsTimeline, etc.)
 * and extracts all Tweet objects including retweets and quoted tweets.
 */
export function extractTweetsFromGraphQL(payload: unknown): TweetRecord[] {
  const map = new Map<string, TweetRecord>();
  const nowMs = Date.now();
  const stack: Array<{ val: unknown; depth: number }> = [{ val: payload, depth: 0 }];
  const MAX_DEPTH = 28;

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || current.depth > MAX_DEPTH) continue;
    const { val, depth } = current;

    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        const item = val[i];
        if (item && typeof item === 'object') {
          stack.push({ val: item, depth: depth + 1 });
        }
      }
      continue;
    }

    const obj = asObj(val);
    if (!obj) continue;

    if (obj.__typename === 'Tweet' || obj.__typename === 'TweetWithVisibilityResults') {
      const parsed = parseSingleTweetNode(obj, nowMs);
      if (parsed) {
        const existing = map.get(parsed.id);
        // Prefer the record that has view counts and video metadata populated
        if (!existing) {
          map.set(parsed.id, parsed);
        } else {
          const mergedViews = existing.views === null && parsed.views !== null;
          const mergedVideos = existing.videos.length === 0 && parsed.videos.length > 0;
          if (mergedViews || mergedVideos) {
            map.set(parsed.id, {
              ...parsed,
              views: parsed.views ?? existing.views,
              viewsState: parsed.viewsState ?? existing.viewsState,
              videos: parsed.videos.length > 0 ? parsed.videos : existing.videos,
            });
          }
        }
      }
    }

    for (const key of Object.keys(obj)) {
      // Skip giant irrelevant subtrees for performance
      if (
        key === 'clientEventInfo' ||
        key === 'feedbackInfo' ||
        key === 'entities' ||
        key === 'extended_entities' ||
        key === 'card' ||
        key === 'unified_card'
      ) {
        continue;
      }
      const child = obj[key];
      if (child && typeof child === 'object') {
        stack.push({ val: child, depth: depth + 1 });
      }
    }
  }

  return Array.from(map.values());
}
