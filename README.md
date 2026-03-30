# x-bookmarks-exporter

Export your X/Twitter bookmarks to CSV, JSON, and Markdown. Free, no API key needed.

[![npm](https://img.shields.io/npm/v/x-bookmarks-exporter)](https://www.npmjs.com/package/x-bookmarks-exporter)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Why

X/Twitter charges $200/month for API access to export your own bookmarks. That's absurd -- your data should be yours. This tool uses your browser cookies to access bookmarks directly, the same way your browser does. No API key, no paid tier, no third-party service.

## Quick Start

```bash
npm install -g x-bookmarks-exporter
x-bookmarks auth
x-bookmarks export
```

That's it. Your bookmarks are now in `~/.x-bookmarks/bookmarks.csv`.

## Setup

You need two cookie values from your browser. This takes about 30 seconds.

### Step 1: Open X in your browser

Go to [x.com](https://x.com) and make sure you're logged in.

### Step 2: Open DevTools

- **Mac:** Press `Cmd + Option + I`
- **Windows/Linux:** Press `Ctrl + Shift + I`

### Step 3: Find your cookies

1. Click the **Application** tab at the top of DevTools. (If you don't see it, click the `>>` arrows to find it.)
2. In the left sidebar, expand **Storage > Cookies** and click **https://x.com**.
3. You'll see a table of cookies. Find these two rows:

| Name | What to do |
|------|------------|
| `auth_token` | Double-click the **Value** cell, then copy it (`Cmd+C` / `Ctrl+C`) |
| `ct0` | Double-click the **Value** cell, then copy it (`Cmd+C` / `Ctrl+C`) |

### Step 4: Run auth

```bash
x-bookmarks auth
```

Paste each value when prompted. The tool validates them immediately and confirms when auth is set up.

## Usage

### Export bookmarks

```bash
# Incremental export (only fetches new bookmarks since last export)
x-bookmarks export

# Full re-export (fetches everything from scratch)
x-bookmarks export --full
```

The export handles pagination automatically and respects rate limits. A typical export of 1,000 bookmarks takes 1-2 minutes.

### Search bookmarks

```bash
x-bookmarks search "machine learning"
x-bookmarks search "from:elonmusk"
```

Searches your locally exported bookmarks by text content, author, or URL. No network request needed.

### View statistics

```bash
x-bookmarks stats
```

Shows total bookmark count, date range, top authors, and export history.

### Help

```bash
x-bookmarks help
```

## Output Formats

All files are saved to `~/.x-bookmarks/`:

| File | Format | Use case |
|------|--------|----------|
| `bookmarks.csv` | CSV | Open in Excel, Google Sheets, or any spreadsheet app. Primary export format. |
| `bookmarks.json` | JSON | Full structured data including metadata. For programmatic use. |
| `bookmarks.md` | Markdown | Human-readable format grouped by date. Good for reading or pasting into notes. |
| `bookmarks-links.txt` | Plain text | One URL per line. Useful for bulk import into other tools. |

## How It Works

1. **Auth:** You provide two browser cookies (`auth_token` and `ct0`) that prove your identity to X's servers -- the same cookies your browser sends on every request.
2. **Endpoint detection:** The tool fetches Twitter's JavaScript bundles and extracts the current GraphQL Bookmarks endpoint ID. This ID changes periodically when Twitter deploys updates.
3. **Pagination:** Bookmarks are fetched in pages using cursor-based pagination, the same way the bookmarks page loads in your browser as you scroll.
4. **Rate limiting:** The tool automatically pauses when approaching rate limits and retries with backoff.
5. **Incremental sync:** On subsequent runs, only new bookmarks (those added since the last export) are fetched and merged with existing data.
6. **Export:** Data is written to all four output formats simultaneously.

## FAQ

### Is it safe to share my cookies?

**Do not share your cookies with anyone.** They grant full access to your X account. This tool stores them locally in `~/.x-bookmarks/auth.json` (permissions restricted to owner-only) and only sends them to X's own servers. The code is open source -- you can verify this yourself.

### How long do cookies last?

The `auth_token` cookie is typically valid for about one year. The `ct0` (CSRF token) may rotate more frequently. If exports start failing with auth errors, run `x-bookmarks auth` again to refresh your cookies.

### Can I automate exports?

Yes. After initial auth setup, `x-bookmarks export` runs non-interactively. You can add it to a cron job:

```bash
# Export bookmarks daily at 9am
0 9 * * * /usr/local/bin/x-bookmarks export >> /tmp/x-bookmarks.log 2>&1
```

### What Node.js version do I need?

Node.js 18 or later. The tool uses native `fetch` which was stabilized in Node 18.

### What if the export breaks after a Twitter update?

The tool auto-detects Twitter's GraphQL endpoint from their JavaScript bundles. If Twitter changes their bundle structure significantly, the endpoint detection may need updating. Open an issue on GitHub.

### Does this violate Twitter's Terms of Service?

This tool accesses your own data using your own authenticated session, the same way your browser does. It does not use the paid API. Use it at your own discretion.

## License

[MIT](LICENSE)
