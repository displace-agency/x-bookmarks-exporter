import { loadBookmarks, loadState } from './config.js';

export function showStats(): void {
  const bookmarks = loadBookmarks();
  const state = loadState();

  if (bookmarks.length === 0) {
    console.log('No bookmarks found. Run: x-bookmarks export');
    return;
  }

  // Date range
  const dates = bookmarks
    .map((b) => b.created_at)
    .filter(Boolean)
    .sort();
  const oldest = dates[0] ? new Date(dates[0]).toISOString().split('T')[0] : '?';
  const newest = dates[dates.length - 1]
    ? new Date(dates[dates.length - 1]).toISOString().split('T')[0]
    : '?';

  // Top authors
  const authorCounts = new Map<string, number>();
  for (const bm of bookmarks) {
    const key = `@${bm.author_handle}`;
    authorCounts.set(key, (authorCounts.get(key) ?? 0) + 1);
  }
  const topAuthors = [...authorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);

  // Media stats
  const withMedia = bookmarks.filter((b) => b.media_urls.length > 0).length;
  const withQuotes = bookmarks.filter((b) => b.quote_tweet).length;

  console.log('\n--- Bookmark Statistics ---\n');
  console.log(`  Total bookmarks:   ${bookmarks.length}`);
  console.log(`  With media:        ${withMedia}`);
  console.log(`  With quote tweets: ${withQuotes}`);
  console.log(`  Unique authors:    ${authorCounts.size}`);
  console.log(`  Date range:        ${oldest} to ${newest}`);

  if (state.last_export_date) {
    console.log(`  Last export:       ${new Date(state.last_export_date).toISOString().split('T')[0]}`);
  }

  console.log('\n  Top authors:');
  for (const [author, count] of topAuthors) {
    const bar = '#'.repeat(Math.min(count, 40));
    console.log(`    ${author.padEnd(25)} ${String(count).padStart(4)}  ${bar}`);
  }

  console.log('');
}
