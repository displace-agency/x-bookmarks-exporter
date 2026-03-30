import type { Bookmark } from './config.js';

export function toMarkdown(bookmarks: Bookmark[]): string {
  if (bookmarks.length === 0) return '# X/Twitter Bookmarks\n\nNo bookmarks found.\n';

  const grouped = new Map<string, Bookmark[]>();

  for (const bm of bookmarks) {
    const date = bm.created_at
      ? new Date(bm.created_at).toISOString().split('T')[0]
      : 'unknown-date';
    if (!grouped.has(date)) grouped.set(date, []);
    grouped.get(date)!.push(bm);
  }

  // Sort dates descending
  const sortedDates = [...grouped.keys()].sort((a, b) => b.localeCompare(a));

  let md = `# X/Twitter Bookmarks\n\n`;
  md += `> Exported: ${new Date().toISOString()}\n`;
  md += `> Total: ${bookmarks.length} bookmarks\n\n`;

  for (const date of sortedDates) {
    md += `## ${date}\n\n`;
    const items = grouped.get(date)!;

    for (const bm of items) {
      const truncatedText = bm.text.length > 280
        ? bm.text.slice(0, 280) + '...'
        : bm.text;

      md += `### [@${bm.author_handle}](https://x.com/${bm.author_handle}) - ${bm.author_name}\n\n`;
      md += `${truncatedText}\n\n`;
      md += `[View tweet](${bm.tweet_url})`;

      if (bm.media_urls.length > 0) {
        md += ` | Media: ${bm.media_urls.map((u, i) => `[${i + 1}](${u})`).join(', ')}`;
      }

      if (bm.quote_tweet) {
        md += `\n\n> **Quoting @${bm.quote_tweet.author_handle}:** ${bm.quote_tweet.text.slice(0, 200)}${bm.quote_tweet.text.length > 200 ? '...' : ''}\n> [View quoted tweet](${bm.quote_tweet.tweet_url})`;
      }

      md += '\n\n---\n\n';
    }
  }

  return md;
}

export function toCsv(bookmarks: Bookmark[]): string {
  const BOM = '\uFEFF';
  const header = 'Date,Time (UTC),Author,Author Name,Tweet Text,Tweet URL,Media Count,Media Type,Has Quote,QT Author,QT Text';

  const esc = (s: string) => '"' + s.replace(/"/g, '""') + '"';

  const rows = bookmarks.map((bm) => {
    const d = bm.created_at ? new Date(bm.created_at) : null;
    const date = d ? d.toISOString().split('T')[0] : '';
    const time = d ? d.toISOString().split('T')[1].replace('Z', '') : '';

    const media = bm.media_urls.length > 0
      ? (bm.media_urls[0].includes('.mp4') ? 'video' : 'image')
      : '';

    return [
      date,
      time,
      esc(bm.author_handle),
      esc(bm.author_name),
      esc(bm.text),
      bm.tweet_url,
      String(bm.media_urls.length),
      media,
      bm.quote_tweet ? 'yes' : 'no',
      esc(bm.quote_tweet?.author_handle ?? ''),
      esc(bm.quote_tweet?.text ?? ''),
    ].join(',');
  });

  return BOM + header + '\n' + rows.join('\n') + '\n';
}

export function toLinksFile(bookmarks: Bookmark[]): string {
  return bookmarks.map((bm) => bm.tweet_url).join('\n') + '\n';
}
