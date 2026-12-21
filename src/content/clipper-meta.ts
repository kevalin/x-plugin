import type { TweetRecord } from '@/lib/types';

const STATUS_PATH_RE = /^\/([A-Za-z0-9_]+)\/status\/(\d+)/;

const META_NAMES = [
  'xm-title',
  'xm-author',
  'xm-handle',
  'xm-avatar',
  'xm-url',
  'xm-published',
  'xm-published-at',
  'xm-summary',
] as const;

type MetaName = (typeof META_NAMES)[number];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateLocal(dateStr: string | null): { date: string; dateTime: string } {
  const ts = dateStr ? Date.parse(dateStr) : NaN;
  const d = Number.isNaN(ts) ? new Date() : new Date(ts);
  const yyyy = d.getFullYear();
  const mm = pad2(d.getMonth() + 1);
  const dd = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  return {
    date: `${yyyy}-${mm}-${dd}`,
    dateTime: `${yyyy}-${mm}-${dd} ${hh}:${min}`,
  };
}

function sanitizeFilenameSegment(text: string): string {
  return text
    .replace(/[\\/:*?"<>|#^\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildReadableTitle(
  authorName: string,
  handle: string,
  plainText: string,
  date: string,
): string {
  const displayAuthor = sanitizeFilenameSegment(authorName || handle);
  const firstLine =
    plainText
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.length > 0) ?? '';

  let snippet = sanitizeFilenameSegment(firstLine);
  if (snippet.length > 42) {
    snippet = `${snippet.slice(0, 42).trim()}…`;
  }

  if (snippet) {
    return displayAuthor ? `${displayAuthor} - ${snippet}` : snippet;
  }
  return displayAuthor ? `${displayAuthor} - ${date}` : `X Post ${date}`;
}

function buildSummary(plainText: string): string {
  const singleLine = plainText.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= 140) return singleLine;
  return `${singleLine.slice(0, 140).trim()}…`;
}

function upsertMeta(name: MetaName, content: string): void {
  if (!document.head) return;
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.appendChild(meta);
  }
  if (meta.content !== content) {
    meta.content = content;
  }
}

export function clearClipperMeta(): void {
  if (!document.head) return;
  for (const name of META_NAMES) {
    document.head.querySelector(`meta[name="${name}"]`)?.remove();
  }
}

function extractFocalDomMeta(handleFromUrl: string) {
  const articles = document.querySelectorAll<HTMLElement>('article[data-testid="tweet"]');
  const focalArticle = articles[0] ?? null;
  for (const art of articles) {
    if (art === focalArticle) {
      art.dataset.xmFocal = 'true';
    } else if (art.dataset.xmFocal) {
      delete art.dataset.xmFocal;
    }
  }

  const textEl = focalArticle?.querySelector<HTMLElement>('[data-testid="tweetText"]');
  const userNameEl = focalArticle?.querySelector<HTMLElement>('[data-testid="User-Name"]');
  const timeEl = focalArticle?.querySelector<HTMLTimeElement>('time[datetime]');
  const avatarImg = focalArticle?.querySelector<HTMLImageElement>(
    'img[src*="pbs.twimg.com/profile_images"]',
  );

  const authorName = userNameEl?.querySelector<HTMLElement>('a span')?.textContent?.trim() ?? '';
  const avatarUrl = (avatarImg?.src ?? '').replace('_normal.', '_bigger.');
  // DOM innerText naturally displays readable domains (e.g. "singularity-index.org") without raw t.co noise
  const plainText = textEl?.innerText?.trim() ?? '';
  const createdAt = timeEl?.getAttribute('datetime') ?? null;

  return {
    authorName: authorName || handleFromUrl,
    handle: handleFromUrl,
    avatarUrl,
    plainText,
    createdAt,
  };
}

/**
 * Minimal metadata bridge for Obsidian Web Clipper + Bases:
 * Web Clipper natively extracts body text, hyperlinks, formatting & media via {{content}}.
 * x-plugin only injects clean, single-valued <meta name="xm-*"> tags for Bases table columns.
 */
export function syncFocalClipperMeta(
  enabled: boolean,
  getTweetById: (id: string) => TweetRecord | undefined,
): void {
  if (!enabled) {
    clearClipperMeta();
    return;
  }

  const match = STATUS_PATH_RE.exec(window.location.pathname);
  const urlHandle = match?.[1];
  const tweetId = match?.[2];

  if (!urlHandle || !tweetId) {
    clearClipperMeta();
    return;
  }

  const record = getTweetById(tweetId);
  const dom = extractFocalDomMeta(urlHandle);

  const handle = record?.author.screenName || dom.handle;
  const authorName = record?.author.name || dom.authorName || handle;
  const avatarUrl = record?.author.avatarUrl || dom.avatarUrl;
  const plainText = dom.plainText || record?.fullText || '';
  const { date, dateTime } = formatDateLocal(record?.createdAt ?? dom.createdAt);
  const canonicalUrl = `https://x.com/${handle}/status/${tweetId}`;

  upsertMeta('xm-title', buildReadableTitle(authorName, handle, plainText, date));
  upsertMeta('xm-author', authorName);
  upsertMeta('xm-handle', `@${handle}`);
  upsertMeta('xm-avatar', avatarUrl);
  upsertMeta('xm-url', canonicalUrl);
  upsertMeta('xm-published', date);
  upsertMeta('xm-published-at', dateTime);
  upsertMeta('xm-summary', buildSummary(plainText));
}
