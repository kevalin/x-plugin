import { extractTweetsFromGraphQL } from '@/lib/parser';
import { XPLUGIN_MSG_CHANNEL, type TweetRecord, type XPluginGraphQLMessage } from '@/lib/types';

const READY_CHANNEL = '__X_PLUGIN_READY_V1__';
const GRAPHQL_PATH_PATTERN = /\/i\/api\/graphql\/[^/]+\/([A-Za-z0-9_]+)/;
const MAX_BUFFER = 300;

function extractGraphQLEndpoint(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = GRAPHQL_PATH_PATTERN.exec(url);
  return match?.[1] ?? null;
}

/**
 * Fast pre-check before JSON.parse so we automatically capture EVERY current and future
 * X GraphQL endpoint that returns tweets (HomeTimeline, UserOriginalsTimeline, UserTweets,
 * SearchTimeline, Bookmarks, Lists, Communities, TweetDetail, etc.) without a brittle allowlist.
 */
function responseMayContainTweets(rawText: string): boolean {
  return (
    rawText.includes('"__typename":"Tweet"') ||
    rawText.includes('"__typename":"TweetWithVisibilityResults"') ||
    rawText.includes('"__typename": "Tweet"')
  );
}

export default defineContentScript({
  matches: ['https://x.com/*', 'https://twitter.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const guardKey = '__xPluginInterceptorInstalled';
    if ((window as unknown as Record<string, unknown>)[guardKey]) return;
    (window as unknown as Record<string, unknown>)[guardKey] = true;

    const buffer: TweetRecord[] = [];

    const postTweets = (endpoint: string, tweets: TweetRecord[]) => {
      if (tweets.length === 0) return;
      const message: XPluginGraphQLMessage = {
        channel: XPLUGIN_MSG_CHANNEL,
        endpoint,
        tweets,
      };
      window.postMessage(message, window.location.origin);
    };

    const dispatchRawResponse = (endpoint: string, rawText: string) => {
      if (!rawText || !responseMayContainTweets(rawText)) return;
      try {
        const json = JSON.parse(rawText);
        const tweets = extractTweetsFromGraphQL(json);
        if (tweets.length === 0) return;

        buffer.push(...tweets);
        if (buffer.length > MAX_BUFFER) {
          buffer.splice(0, buffer.length - MAX_BUFFER);
        }
        postTweets(endpoint, tweets);
      } catch {
        // Ignore malformed/non-JSON responses
      }
    };

    // Replay buffered tweets when isolated content script announces readiness
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if ((event.data as { channel?: string } | null)?.channel === READY_CHANNEL) {
        if (buffer.length > 0) {
          postTweets('ReplayBuffer', [...buffer]);
        }
      }
    });

    // 1. Hook XMLHttpRequest (primary transport for X GraphQL)
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null,
    ) {
      const urlStr = typeof url === 'string' ? url : url.toString();
      (this as unknown as { __xmEndpoint?: string | null }).__xmEndpoint =
        extractGraphQLEndpoint(urlStr);
      return origOpen.call(this, method, url, async ?? true, username, password);
    };

    XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
      const endpoint = (this as unknown as { __xmEndpoint?: string | null }).__xmEndpoint;
      if (endpoint) {
        this.addEventListener(
          'load',
          () => {
            try {
              if (this.status >= 200 && this.status < 300 && typeof this.responseText === 'string') {
                dispatchRawResponse(endpoint, this.responseText);
              }
            } catch {
              // Ignore non-text responseType (e.g. blob/arraybuffer)
            }
          },
          { once: true },
        );
      }
      return origSend.call(this, body);
    };

    // 2. Hook fetch (fallback for GraphQL endpoints routed through fetch)
    const origFetch = window.fetch;
    window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
      const response = await origFetch.call(this, input, init);
      try {
        const urlStr =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const endpoint = extractGraphQLEndpoint(urlStr);
        if (endpoint && response.ok) {
          const cloned = response.clone();
          void (async () => {
            try {
              const rawText = await cloned.text();
              dispatchRawResponse(endpoint, rawText);
            } catch {
              // Ignore non-text bodies
            }
          })();
        }
      } catch {
        // Never break X's native network requests
      }
      return response;
    };
  },
});
