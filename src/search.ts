import { loadBookmarks } from './config.js';

export function searchBookmarks(query: string): void {
  const bookmarks = loadBookmarks();
  if (bookmarks.length === 0) {
    console.log('No bookmarks found. Run: x-bookmarks export');
    return;
  }

  const lower = query.toLowerCase();
  const results = bookmarks.filter((bm) => {
    return (
      bm.text.toLowerCase().includes(lower) ||
      bm.author_handle.toLowerCase().includes(lower) ||
      bm.author_name.toLowerCase().includes(lower) ||
      (bm.quote_tweet?.text.toLowerCase().includes(lower) ?? false)
    );
  });

  if (results.length === 0) {
    console.log(`No bookmarks matching "${query}".`);
    return;
  }

  console.log(`Found ${results.length} bookmark(s) matching "${query}":\n`);

  for (const bm of results) {
    const date = bm.created_at
      ? new Date(bm.created_at).toISOString().split('T')[0]
      : '?';
    const preview = bm.text.length > 120 ? bm.text.slice(0, 120) + '...' : bm.text;

    console.log(`  @${bm.author_handle} (${date})`);
    console.log(`  ${preview}`);
    console.log(`  ${bm.tweet_url}\n`);
  }
}
