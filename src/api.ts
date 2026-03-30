import { getAuth } from './auth.js';
import { loadState, saveState, type Bookmark } from './config.js';

// Public bearer token embedded in Twitter's web app (same for all users)
const BEARER_TOKEN =
  'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

const GRAPHQL_BASE = 'https://x.com/i/api/graphql';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FEATURES = {
  graphql_timeline_v2_bookmark_timeline: true,
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false,
  creator_subscriptions_quote_tweet_preview_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  rweb_video_timestamps_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  responsive_web_enhance_cards_enabled: false,
};

const FIELD_TOGGLES = {
  withArticlePlainText: false,
  withArticleRichContentState: false,
  withGrokAnalyze: false,
  withDisallowedReplyControls: false,
};

function buildHeaders(auth: { auth_token: string; ct0: string }) {
  return {
    authorization: `Bearer ${BEARER_TOKEN}`,
    cookie: `auth_token=${auth.auth_token}; ct0=${auth.ct0}`,
    'x-csrf-token': auth.ct0,
    'x-twitter-active-user': 'yes',
    'x-twitter-auth-type': 'OAuth2Session',
    'x-twitter-client-language': 'en',
    'content-type': 'application/json',
    referer: 'https://x.com/i/bookmarks',
    'user-agent': USER_AGENT,
  };
}

async function detectQueryId(auth: { auth_token: string; ct0: string }): Promise<string> {
  console.log('  Detecting API endpoint...');

  const pageRes = await fetch('https://x.com/i/bookmarks', {
    headers: {
      cookie: `auth_token=${auth.auth_token}; ct0=${auth.ct0}`,
      'user-agent': USER_AGENT,
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });

  if (pageRes.status === 302 || pageRes.status === 301) {
    throw new Error(
      'X redirected to login page -- cookies are expired or invalid.\nRun:  x-bookmarks auth'
    );
  }

  const html = await pageRes.text();

  if (html.includes('LoginForm') || html.includes('/i/flow/login')) {
    throw new Error(
      'X returned a login page -- cookies are expired or invalid.\nRun:  x-bookmarks auth'
    );
  }

  // Step 2: Find the webpack runtime (inline script with chunk maps)
  const inlineScripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  const runtime = inlineScripts
    .map((m) => m[1])
    .find((s) => s.includes('__SCRIPTS_LOADED__') && s.includes('g.u='));

  if (!runtime) {
    // Fallback: check main bundle directly
    const mainMatch = html.match(/src="(https:\/\/abs\.twimg\.com\/responsive-web\/client-web\/main\.[^"]+\.js)"/);
    if (mainMatch) {
      const mainJs = await (await fetch(mainMatch[1], { signal: AbortSignal.timeout(15_000) })).text();
      const match = mainJs.match(/queryId:"([^"]+)",operationName:"Bookmarks"/);
      if (match) {
        console.log(`  Found endpoint: ${match[1]}`);
        return match[1];
      }
    }
    throw new Error('Could not find webpack runtime in page HTML.');
  }

  // Step 3: Find the Bookmarks chunk name and hash from the runtime
  // The runtime contains: g.u = e => ({...nameMap...}[e] || e) + "." + {...hashMap...}[e] + ".js"
  // Find chunk with "Bookmarks" in its name
  const chunkNameMatch = runtime.match(/(\d+):"shared~bundle\.BookmarkFolders~bundle\.Bookmarks"/);
  const chunkNameAlt = runtime.match(/(\d+):"bundle\.Bookmarks"/);
  const chunkId = chunkNameMatch?.[1] ?? chunkNameAlt?.[1];

  if (!chunkId) {
    throw new Error('Could not find Bookmarks chunk in webpack runtime.');
  }

  // Get the chunk name and hash
  const namePattern = new RegExp(`${chunkId}:"([^"]+)"`);
  const nameResult = runtime.match(namePattern);
  const chunkName = nameResult?.[1] ?? chunkId;

  // Find all hash occurrences for this chunk ID (the second one is the content hash)
  const hashMatches = [...runtime.matchAll(new RegExp(`${chunkId}:"([a-f0-9]{7,8})"`, 'g'))];
  if (hashMatches.length === 0) {
    throw new Error(`Could not find hash for chunk ${chunkId}.`);
  }
  // The hash map entry is the one with 7-char hex values
  const chunkHash = hashMatches[hashMatches.length - 1][1];

  // Step 4: Fetch the chunk JS file
  // Twitter uses 8-char hashes in filenames but sometimes stores 7 in the map
  const baseUrl = 'https://abs.twimg.com/responsive-web/client-web/';
  let chunkJs = '';

  for (const suffix of [chunkHash, chunkHash + 'a', chunkHash + 'b']) {
    const chunkUrl = `${baseUrl}${chunkName}.${suffix}.js`;
    const res = await fetch(chunkUrl, { headers: { referer: 'https://x.com/' }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) {
      chunkJs = await res.text();
      break;
    }
  }

  if (!chunkJs) {
    throw new Error(`Could not fetch Bookmarks chunk: ${chunkName}.${chunkHash}.js`);
  }

  // Step 5: Extract the Bookmarks query ID from the chunk
  const queryMatch = chunkJs.match(/queryId:"([^"]+)",operationName:"Bookmarks"/);
  if (!queryMatch) {
    throw new Error('Could not find Bookmarks query ID in chunk.');
  }

  console.log(`  Found endpoint: ${queryMatch[1]}`);
  return queryMatch[1];
}

async function getQueryId(auth: { auth_token: string; ct0: string }): Promise<string> {
  // Check cached query ID first
  const state = loadState();
  if (state.query_id) {
    return state.query_id;
  }

  const queryId = await detectQueryId(auth);

  // Cache it
  saveState({ ...state, query_id: queryId });
  return queryId;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface BookmarksPage {
  bookmarks: Bookmark[];
  nextCursor: string | null;
}

function parseTweet(result: any): Bookmark | null {
  try {
    // Handle tweet with visibility results wrapper
    const tweet = result.tweet || result;
    const legacy = tweet.legacy;
    if (!legacy) return null;

    const userResult = tweet.core?.user_results?.result;
    const userCore = userResult?.core ?? userResult?.legacy;
    const authorHandle = userCore?.screen_name ?? 'unknown';
    const authorName = userCore?.name ?? 'Unknown';
    const authorId = userResult?.rest_id ?? '';

    // Media URLs
    const mediaUrls: string[] = [];
    const extMedia = legacy.extended_entities?.media ?? legacy.entities?.media ?? [];
    for (const m of extMedia) {
      if (m.type === 'video' || m.type === 'animated_gif') {
        // Get highest bitrate video variant
        const variants = m.video_info?.variants ?? [];
        const mp4s = variants
          .filter((v: any) => v.content_type === 'video/mp4')
          .sort((a: any, b: any) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
        if (mp4s.length > 0) {
          mediaUrls.push(mp4s[0].url.split('?')[0]);
        } else if (m.media_url_https) {
          mediaUrls.push(m.media_url_https);
        }
      } else if (m.media_url_https) {
        mediaUrls.push(m.media_url_https);
      }
    }

    // Quote tweet
    let quoteTweet: Bookmark['quote_tweet'];
    const qtResult = tweet.quoted_status_result?.result;
    if (qtResult) {
      const qt = qtResult.tweet || qtResult;
      const qtLegacy = qt.legacy;
      const qtUserResult = qt.core?.user_results?.result;
      const qtUser = qtUserResult?.core ?? qtUserResult?.legacy;
      if (qtLegacy && qtUser) {
        quoteTweet = {
          id: qt.rest_id ?? qtResult.rest_id ?? '',
          text: qtLegacy.full_text ?? '',
          author_handle: qtUser.screen_name ?? 'unknown',
          author_name: qtUser.name ?? 'Unknown',
          tweet_url: `https://x.com/${qtUser.screen_name}/status/${qt.rest_id ?? qtResult.rest_id}`,
        };
      }
    }

    return {
      id: tweet.rest_id ?? result.rest_id ?? '',
      text: legacy.full_text ?? '',
      author_handle: authorHandle,
      author_name: authorName,
      author_id: authorId,
      created_at: legacy.created_at ?? '',
      tweet_url: `https://x.com/${authorHandle}/status/${tweet.rest_id ?? result.rest_id}`,
      media_urls: mediaUrls,
      quote_tweet: quoteTweet,
    };
  } catch {
    return null;
  }
}

async function fetchBookmarksPage(
  queryId: string,
  auth: { auth_token: string; ct0: string },
  cursor?: string
): Promise<BookmarksPage> {
  const variables: any = {
    count: 20,
    includePromotedContent: false,
  };
  if (cursor) {
    variables.cursor = cursor;
  }

  const params = new URLSearchParams({
    variables: JSON.stringify(variables),
    features: JSON.stringify(FEATURES),
    fieldToggles: JSON.stringify(FIELD_TOGGLES),
  });

  const url = `${GRAPHQL_BASE}/${queryId}/Bookmarks?${params}`;
  const res = await fetch(url, { headers: buildHeaders(auth) });

  if (res.status === 429) {
    const resetHeader = res.headers.get('x-rate-limit-reset');
    const resetTime = resetHeader ? parseInt(resetHeader) * 1000 : Date.now() + 60_000;
    const waitMs = Math.max(resetTime - Date.now(), 5_000);
    const waitSec = Math.ceil(waitMs / 1000);
    console.log(`  Rate limited. Waiting ${waitSec}s...`);
    await sleep(waitMs);
    return fetchBookmarksPage(queryId, auth, cursor);
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      'Authentication failed (cookies may have expired).\nRun:  x-bookmarks auth'
    );
  }

  if (!res.ok) {
    const text = await res.text();
    // If query ID is stale, clear cache and retry with auto-detect
    if (res.status === 400 || text.includes('Could not resolve')) {
      const state = loadState();
      state.query_id = undefined;
      saveState(state);
      throw new Error('STALE_QUERY_ID');
    }
    throw new Error(`API error (${res.status}): ${text.slice(0, 300)}`);
  }

  const data = await res.json();
  const instructions =
    data?.data?.bookmark_timeline_v2?.timeline?.instructions ?? [];

  const bookmarks: Bookmark[] = [];
  let nextCursor: string | null = null;

  for (const instruction of instructions) {
    const entries = instruction.entries ?? [];
    for (const entry of entries) {
      // Cursor entries
      if (entry.content?.cursorType === 'Bottom' || entry.entryId?.startsWith('cursor-bottom')) {
        nextCursor = entry.content?.value ?? null;
        continue;
      }

      // Tweet entries
      const tweetResult = entry.content?.itemContent?.tweet_results?.result;
      if (tweetResult) {
        const bookmark = parseTweet(tweetResult);
        if (bookmark) bookmarks.push(bookmark);
      }
    }
  }

  return { bookmarks, nextCursor };
}

export async function fetchAllBookmarks(
  knownIds?: Set<string>,
  onPage?: (count: number) => void
): Promise<Bookmark[]> {
  const auth = getAuth();
  let queryId: string;

  try {
    queryId = await getQueryId(auth);
  } catch (err: any) {
    throw err;
  }

  const all: Bookmark[] = [];
  let cursor: string | undefined;
  let retried = false;

  while (true) {
    let page: BookmarksPage;
    try {
      page = await fetchBookmarksPage(queryId, auth, cursor);
    } catch (err: any) {
      // Stale query ID -- re-detect once
      if (err.message === 'STALE_QUERY_ID' && !retried) {
        retried = true;
        cursor = undefined;
        console.log('  Endpoint changed, re-detecting...');
        queryId = await detectQueryId(auth);
        const state = loadState();
        saveState({ ...state, query_id: queryId });
        continue;
      }
      throw err;
    }

    if (page.bookmarks.length === 0) break;

    // Incremental: stop when we hit known bookmarks
    if (knownIds) {
      let hitKnown = false;
      for (const bm of page.bookmarks) {
        if (knownIds.has(bm.id)) {
          hitKnown = true;
          break;
        }
        all.push(bm);
      }
      if (hitKnown) break;
    } else {
      all.push(...page.bookmarks);
    }

    onPage?.(all.length);

    if (!page.nextCursor) break;
    cursor = page.nextCursor;

    // Polite delay between pages
    await sleep(1_500);
  }

  return all;
}
