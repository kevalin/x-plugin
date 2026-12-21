import type { AuthorProfile, TweetRecord } from './types';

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
    bio,
  };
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
        // Prefer the record that has view counts populated
        if (!existing || (existing.views === null && parsed.views !== null)) {
          map.set(parsed.id, parsed);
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
