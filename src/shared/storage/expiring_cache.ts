/**
 * @fileoverview Cache entries with an age limit, stored as
 * `<time>|v1|<json>`.
 *
 * Dub and poster entries are also mirrored in memory: the poster grid reads
 * dozens per page, and each storage read is a round trip to the browser. Their
 * writes are batched. Other entries go straight to storage.
 */

import {readValue, removeValues, writeValue} from './storage.js';
import {STORAGE_PREFIXES} from './storage_keys.js';

const HOUR_MS = 60 * 60 * 1000;
/** How long an entry stays fresh unless the caller says otherwise. */
export const DEFAULT_CACHE_TTL_MS = 24 * HOUR_MS;
/** Poster addresses rarely change, so they live much longer. */
export const POSTER_TTL_MS = 30 * 24 * HOUR_MS;

const VERSION_TAG = 'v1|';
const FLUSH_DELAY_MS = 300;
const MIRRORED_PREFIXES = [
  STORAGE_PREFIXES.episodeDub,
  STORAGE_PREFIXES.homeDub,
  STORAGE_PREFIXES.poster,
];

const mirror = new Map<string, string>();
const pendingWrites = new Map<string, string>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let hydration: Promise<void> | undefined;
let legacyKeys: string[] = [];
let isWatching = false;

function isMirrored(key: string): boolean {
  return MIRRORED_PREFIXES.some(prefix => key.startsWith(prefix));
}

/** Splits a stored entry, or returns undefined if it isn't one. */
export function parseCacheEntry(
  raw: unknown,
): {savedAt: number; json: string} | undefined {
  if (typeof raw !== 'string') return undefined;
  const pipe = raw.indexOf('|');
  const savedAt = Number(raw.slice(0, pipe));
  const rest = raw.slice(pipe + 1);
  if (pipe === -1 || !Number.isFinite(savedAt)) return undefined;
  if (!rest.startsWith(VERSION_TAG)) return undefined;
  return {savedAt, json: rest.slice(VERSION_TAG.length)};
}

/** Builds the stored form of `value`, stamped with the current time. */
export function createCacheEntry(value: unknown): string {
  return `${Date.now()}|${VERSION_TAG}${JSON.stringify(value)}`;
}

function decode(raw: unknown, ttlMs: number): unknown {
  const entry = parseCacheEntry(raw);
  if (!entry || Date.now() - entry.savedAt > ttlMs) return undefined;
  try {
    return JSON.parse(entry.json);
  } catch {
    return undefined;
  }
}

function flushWrites(): void {
  clearTimeout(flushTimer);
  flushTimer = undefined;
  if (pendingWrites.size === 0) return;
  const batch = Object.fromEntries(pendingWrites);
  pendingWrites.clear();
  // Fails if the extension was reloaded; the mirror still serves this page.
  chrome.storage.local.set(batch).catch(() => {});
}

/** Keeps the mirror current and saves pending writes when the page is left. */
function watchChanges(): void {
  if (isWatching) return;
  isWatching = true;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [key, change] of Object.entries(changes)) {
      if (!isMirrored(key)) continue;
      if (typeof change.newValue === 'string') {
        mirror.set(key, change.newValue);
      } else {
        mirror.delete(key);
      }
    }
  });
  // Neither global exists in the background script.
  globalThis.window?.addEventListener('pagehide', flushWrites);
  globalThis.document?.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushWrites();
  });
}

async function fillMirror(): Promise<void> {
  try {
    const all: Record<string, unknown> = await chrome.storage.local.get(null);
    for (const [key, raw] of Object.entries(all)) {
      if (key.startsWith(STORAGE_PREFIXES.legacyHomeDub)) {
        legacyKeys.push(key);
      } else if (isMirrored(key) && typeof raw === 'string') {
        // Anything written while loading is newer than what was read.
        if (!mirror.has(key)) mirror.set(key, raw);
      }
    }
  } catch {
    // Start empty; entries are fetched again.
  }
}

/** Loads the mirrored entries. Safe to call repeatedly. */
export function hydrateCache(): Promise<void> {
  watchChanges();
  hydration ??= fillMirror();
  return hydration;
}

/** Reads a mirrored entry. Call after `await hydrateCache()`. */
export function readCacheSync(
  key: string,
  ttlMs = DEFAULT_CACHE_TTL_MS,
): unknown {
  return decode(mirror.get(key), ttlMs);
}

/** Writes a mirrored entry now and saves it shortly after. */
export function writeCacheSync(key: string, value: unknown): void {
  watchChanges();
  const raw = createCacheEntry(value);
  mirror.set(key, raw);
  pendingWrites.set(key, raw);
  flushTimer ??= setTimeout(flushWrites, FLUSH_DELAY_MS);
}

/** Returns the cached value, or undefined if missing or too old. */
export async function readCache(
  key: string,
  ttlMs = DEFAULT_CACHE_TTL_MS,
): Promise<unknown> {
  if (!isMirrored(key)) return decode(await readValue(key), ttlMs);
  await hydrateCache();
  return readCacheSync(key, ttlMs);
}

/** Caches `value` under `key`. */
export async function writeCache(key: string, value: unknown): Promise<void> {
  if (isMirrored(key)) {
    writeCacheSync(key, value);
  } else {
    await writeValue(key, createCacheEntry(value));
  }
}

/** Removes expired and outdated dub and poster entries. */
export async function collectExpired(
  ttlMs = DEFAULT_CACHE_TTL_MS,
): Promise<void> {
  await hydrateCache();
  const stale = [...legacyKeys];
  legacyKeys = [];
  for (const [key, raw] of mirror) {
    const limit = key.startsWith(STORAGE_PREFIXES.poster)
      ? POSTER_TTL_MS
      : ttlMs;
    const entry = parseCacheEntry(raw);
    if (!entry || Date.now() - entry.savedAt > limit) {
      stale.push(key);
      mirror.delete(key);
    }
  }
  if (stale.length) await removeValues(...stale);
}

/** Removes every dub and poster entry. */
export async function clearDubCache(): Promise<void> {
  await hydrateCache();
  const keys = [...mirror.keys(), ...legacyKeys];
  mirror.clear();
  pendingWrites.clear();
  legacyKeys = [];
  if (keys.length) await removeValues(...keys);
}
