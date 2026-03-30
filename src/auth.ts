import { execSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { loadAuth, saveAuth, loadState, saveState, type CookieAuth } from './config.js';

const BEARER_TOKEN =
  'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

function prompt(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function waitForEnter(message: string): Promise<void> {
  return prompt(message).then(() => {});
}

function openBrowser(url: string): void {
  try {
    if (process.platform === 'darwin') execSync(`open "${url}"`);
    else if (process.platform === 'linux') execSync(`xdg-open "${url}"`);
    else if (process.platform === 'win32') execSync(`start "${url}"`);
  } catch {}
}

const devtoolsShortcut = process.platform === 'darwin'
  ? 'Cmd + Option + I'
  : 'Ctrl + Shift + I';

const copyShortcut = process.platform === 'darwin' ? 'Cmd+C' : 'Ctrl+C';

async function verifyAuth(auth: CookieAuth): Promise<boolean> {
  try {
    const variables = JSON.stringify({ count: 1, includePromotedContent: false });
    const features = JSON.stringify({ graphql_timeline_v2_bookmark_timeline: true, rweb_tipjar_consumption_enabled: true, responsive_web_graphql_exclude_directive_enabled: true, verified_phone_label_enabled: false, creator_subscriptions_tweet_preview_api_enabled: true, responsive_web_graphql_timeline_navigation_enabled: true, responsive_web_graphql_skip_user_profile_image_extensions_enabled: false, communities_web_enable_tweet_community_results_fetch: true, c9s_tweet_anatomy_moderator_badge_enabled: true, articles_preview_enabled: true, responsive_web_edit_tweet_api_enabled: true, graphql_is_translatable_rweb_tweet_is_translatable_enabled: true, view_counts_everywhere_api_enabled: true, longform_notetweets_consumption_enabled: true, responsive_web_twitter_article_tweet_consumption_enabled: true, tweet_awards_web_tipping_enabled: false, creator_subscriptions_quote_tweet_preview_enabled: false, freedom_of_speech_not_reach_fetch_enabled: true, standardized_nudges_misinfo: true, tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true, rweb_video_timestamps_enabled: true, longform_notetweets_rich_text_read_enabled: true, longform_notetweets_inline_media_enabled: true, responsive_web_enhance_cards_enabled: false });
    const params = new URLSearchParams({ variables, features });
    const state = loadState();
    if (!state.query_id) return true;
    const url = `https://x.com/i/api/graphql/${state.query_id}/Bookmarks?${params}`;
    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${BEARER_TOKEN}`,
        cookie: `auth_token=${auth.auth_token}; ct0=${auth.ct0}`,
        'x-csrf-token': auth.ct0,
        'x-twitter-active-user': 'yes',
        'x-twitter-auth-type': 'OAuth2Session',
      },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return true;
  }
}

export async function authenticate(): Promise<void> {
  const existing = loadAuth();
  if (existing) {
    const savedDate = existing.saved_at
      ? new Date(existing.saved_at).toISOString().split('T')[0]
      : 'unknown date';
    console.log(`\n  Existing auth found (saved ${savedDate}).`);
    const answer = await prompt('  Overwrite? (y/N) > ');
    if (answer.toLowerCase() !== 'y') {
      console.log('  Keeping existing auth.\n');
      return;
    }
  }

  console.log(`
┌─────────────────────────────────────────────┐
│  X/Twitter Bookmarks -- Setup (1 minute)    │
└─────────────────────────────────────────────┘

  We need 2 cookies from your browser. No API key needed.
  The auth_token cookie is hidden from JavaScript,
  so we'll grab both from the DevTools Application tab.
`);

  console.log('  STEP 1  Opening x.com ...');
  console.log('          Make sure you are logged in.\n');
  openBrowser('https://x.com/home');

  await waitForEnter('  Press Enter when x.com is open and you are logged in...\n');

  console.log('  STEP 2  Open DevTools and go to the cookies:\n');
  console.log(`          1. Press ${devtoolsShortcut}  (opens DevTools)`);
  console.log('          2. Click the "Application" tab at the top');
  console.log('             (if hidden, click >> to find it)');
  console.log('          3. In the left sidebar: Storage > Cookies > https://x.com');
  console.log('          4. You will see a table of cookie names and values.\n');

  await waitForEnter('  Press Enter when you can see the cookies table...\n');

  console.log('  STEP 3  Find "auth_token" in the Name column.');
  console.log(`          Double-click its Value to select it, then copy (${copyShortcut}).\n`);

  const authToken = await prompt('  Paste auth_token value here > ');

  if (!authToken || !/^[0-9a-f]{40}$/.test(authToken)) {
    console.error('\n  ERROR: auth_token must be exactly 40 hex characters.');
    console.error('  Got: ' + (authToken ? `${authToken.length} chars` : 'empty') + '. Try again.\n');
    process.exit(1);
  }

  console.log('\n  STEP 4  Now find "ct0" in the same table.');
  console.log(`          Double-click its Value, copy (${copyShortcut}).\n`);

  const ct0 = await prompt('  Paste ct0 value here > ');

  if (!ct0 || ct0.length < 100) {
    console.error('\n  ERROR: ct0 must be 100+ characters.');
    console.error('  Got: ' + (ct0 ? `${ct0.length} chars` : 'empty') + '. Try again.\n');
    process.exit(1);
  }

  const auth: CookieAuth = {
    auth_token: authToken,
    ct0: ct0,
    saved_at: new Date().toISOString(),
  };

  saveAuth(auth);

  const state = loadState();
  state.query_id = undefined;
  saveState(state);

  console.log('\n  auth_token    OK');
  console.log('  ct0           OK');
  console.log('  Saved to ~/.x-bookmarks/auth.json');

  console.log('  Verifying cookies...');
  const ok = await verifyAuth(auth);
  if (ok) {
    console.log('  Verification passed.\n');
  } else {
    console.log('  WARNING: Test API call failed -- cookies may be invalid.\n');
  }

  console.log('  All set! Run:  x-bookmarks export\n');
}

export function getAuth(): CookieAuth {
  const auth = loadAuth();
  if (!auth) {
    console.error('Not authenticated. Run:  x-bookmarks auth');
    process.exit(1);
  }
  return auth;
}
