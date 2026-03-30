#!/usr/bin/env node

const [major] = process.versions.node.split('.').map(Number);
if (major < 18) {
  console.error(`Node 18+ required (current: ${process.version})`);
  process.exit(1);
}

import { authenticate } from './auth.js';
import { exportBookmarks } from './export.js';
import { searchBookmarks } from './search.js';
import { showStats } from './stats.js';

const args = process.argv.slice(2);
const command = args[0];

function printUsage(): void {
  console.log(`
x-bookmarks - Export X/Twitter bookmarks

Usage:
  x-bookmarks auth              Authenticate with X API
  x-bookmarks export            Export bookmarks (incremental)
  x-bookmarks export --full     Force full re-export
  x-bookmarks search "query"    Search local bookmarks
  x-bookmarks stats             Show bookmark statistics
  x-bookmarks help              Show this help

Output formats:
  bookmarks.csv          CSV (Excel-compatible, UTF-8 BOM)
  bookmarks.json         Raw JSON (all fields)
  bookmarks.md           Markdown (grouped by date)
  bookmarks-links.txt    One URL per line
`);
}

async function main(): Promise<void> {
  switch (command) {
    case 'auth':
      await authenticate();
      break;

    case 'export': {
      const full = args.includes('--full');
      await exportBookmarks(full);
      break;
    }

    case 'search': {
      const query = args.slice(1).join(' ');
      if (!query) {
        console.error('Usage: x-bookmarks search "query"');
        process.exit(1);
      }
      searchBookmarks(query);
      break;
    }

    case 'stats':
      showStats();
      break;

    case 'help':
    case '--help':
    case '-h':
    case undefined:
      printUsage();
      break;

    default:
      console.error(`Unknown command: ${command}`);
      printUsage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
