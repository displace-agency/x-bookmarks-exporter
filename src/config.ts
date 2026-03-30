import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CONFIG_DIR = join(homedir(), '.x-bookmarks');
const AUTH_FILE = join(CONFIG_DIR, 'auth.json');
const STATE_FILE = join(CONFIG_DIR, 'state.json');
const BOOKMARKS_FILE = join(CONFIG_DIR, 'bookmarks.json');

export function ensureConfigDir(): void {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

export interface CookieAuth {
  auth_token: string;
  ct0: string;
  saved_at: string;
}

export interface ExportState {
  last_export_date: string;
  last_bookmark_ids: string[];
  total_exported: number;
  query_id?: string;
}

export interface Bookmark {
  id: string;
  text: string;
  author_handle: string;
  author_name: string;
  author_id: string;
  created_at: string;
  tweet_url: string;
  media_urls: string[];
  quote_tweet?: {
    id: string;
    text: string;
    author_handle: string;
    author_name: string;
    tweet_url: string;
  };
}

export function loadAuth(): CookieAuth | null {
  ensureConfigDir();
  if (!existsSync(AUTH_FILE)) return null;
  try {
    return JSON.parse(readFileSync(AUTH_FILE, 'utf-8'));
  } catch {
    return null;
  }
}

export function saveAuth(auth: CookieAuth): void {
  ensureConfigDir();
  writeFileSync(AUTH_FILE, JSON.stringify(auth, null, 2));
  chmodSync(AUTH_FILE, 0o600);
}

export function loadState(): ExportState {
  ensureConfigDir();
  if (!existsSync(STATE_FILE)) {
    return { last_export_date: '', last_bookmark_ids: [], total_exported: 0 };
  }
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf-8'));
  } catch {
    return { last_export_date: '', last_bookmark_ids: [], total_exported: 0 };
  }
}

export function saveState(state: ExportState): void {
  ensureConfigDir();
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

export function loadBookmarks(): Bookmark[] {
  ensureConfigDir();
  if (!existsSync(BOOKMARKS_FILE)) return [];
  try {
    return JSON.parse(readFileSync(BOOKMARKS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

export function saveBookmarks(bookmarks: Bookmark[]): void {
  ensureConfigDir();
  writeFileSync(BOOKMARKS_FILE, JSON.stringify(bookmarks, null, 2));
}

export function getOutputDir(): string {
  return CONFIG_DIR;
}

export { CONFIG_DIR, AUTH_FILE };
