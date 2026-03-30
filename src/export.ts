import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  loadBookmarks,
  saveBookmarks,
  loadState,
  saveState,
  getOutputDir,
  type Bookmark,
} from './config.js';
import { fetchAllBookmarks } from './api.js';
import { toMarkdown, toCsv, toLinksFile } from './format.js';

export async function exportBookmarks(full: boolean): Promise<void> {
  const state = loadState();
  const existing = loadBookmarks();
  const existingIds = new Set(existing.map((b) => b.id));

  const isIncremental = !full && existing.length > 0;

  if (isIncremental) {
    console.log(`\n  Incremental export (${existing.length} existing bookmarks)`);
    console.log('  Fetching new bookmarks...\n');
  } else {
    console.log('\n  Full export...\n');
  }

  const newBookmarks = await fetchAllBookmarks(
    isIncremental ? existingIds : undefined,
    (count) => process.stdout.write(`\r  Fetched ${count} bookmarks...`)
  );

  if (newBookmarks.length > 0) {
    process.stdout.write('\n');
  }

  let allBookmarks: Bookmark[];
  if (isIncremental && newBookmarks.length > 0) {
    allBookmarks = [...newBookmarks, ...existing];
    console.log(`  Found ${newBookmarks.length} new bookmarks.`);
  } else if (isIncremental) {
    console.log('  No new bookmarks found.');
    allBookmarks = existing;
  } else {
    allBookmarks = newBookmarks;
    console.log(`  Fetched ${allBookmarks.length} bookmarks total.`);
  }

  // Deduplicate by ID
  const seen = new Set<string>();
  allBookmarks = allBookmarks.filter((bm) => {
    if (seen.has(bm.id)) return false;
    seen.add(bm.id);
    return true;
  });

  // Write all formats
  const outputDir = getOutputDir();

  saveBookmarks(allBookmarks);

  const csv = toCsv(allBookmarks);
  writeFileSync(join(outputDir, 'bookmarks.csv'), csv);
  console.log(`\n  bookmarks.csv        ${join(outputDir, 'bookmarks.csv')}`);

  console.log(`  bookmarks.json       ${join(outputDir, 'bookmarks.json')}`);

  const md = toMarkdown(allBookmarks);
  writeFileSync(join(outputDir, 'bookmarks.md'), md);
  console.log(`  bookmarks.md         ${join(outputDir, 'bookmarks.md')}`);

  const links = toLinksFile(allBookmarks);
  writeFileSync(join(outputDir, 'bookmarks-links.txt'), links);
  console.log(`  bookmarks-links.txt  ${join(outputDir, 'bookmarks-links.txt')}`);

  // Update state (preserve query_id)
  saveState({
    ...state,
    last_export_date: new Date().toISOString(),
    last_bookmark_ids: allBookmarks.slice(0, 100).map((b) => b.id),
    total_exported: allBookmarks.length,
  });

  console.log(`\n  Done. ${allBookmarks.length} bookmarks in ~/.x-bookmarks/\n`);
}
