import { storage } from "./storage.js";

export const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1_000;
export const EP_PREFIX = "d2_";
// h3_ entries also carry the newest dubbed episode ({dubs, total, ep}); the
// older h2_ entries do not, so they are ignored and swept away.
export const HOME_PREFIX = "h3_";
export const LEGACY_HOME_PREFIX = "h2_";
export const POSTER_PREFIX = "p2_";
export const POSTER_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

const CACHE_VERSION = "v1";

export function parseCacheEntry(raw) {
  if (!raw || typeof raw !== "string") return null;
  const pipe = raw.indexOf("|");
  if (pipe === -1) return null;
  const timestamp = Number(raw.slice(0, pipe));
  if (!Number.isFinite(timestamp)) return null;
  const rest = raw.slice(pipe + 1);

  if (!rest.startsWith(CACHE_VERSION + "|")) return null;
  const valuePart = rest.slice(CACHE_VERSION.length + 1);

  return { timestamp, valuePart };
}

export function makeCacheEntry(value) {
  return `${Date.now()}|${CACHE_VERSION}|${JSON.stringify(value)}`;
}

// ---------------------------------------------------------------------------
// In-memory mirror of the dub / home / poster caches.
//
// chrome.storage is asynchronous, so every lookup used to cost a round trip to
// the browser process, and the poster grid does dozens of them per page. The
// mirror is filled once (one storage read per page load) and from then on
// lookups are plain synchronous Map reads, and writes are batched into a
// single storage.set. Other prefixes (Smart Search, Browse, ...) are untouched
// and still go straight to storage.
// ---------------------------------------------------------------------------

const MIRROR_PREFIXES = [EP_PREFIX, HOME_PREFIX, POSTER_PREFIX];
const isMirrored = (key) => MIRROR_PREFIXES.some((p) => key.startsWith(p));

const mirror = new Map();
let hydrating = null;
let legacyKeys = [];

const pendingWrites = {};
let flushTimer = null;
const FLUSH_DELAY_MS = 300;

function flushWrites() {
  clearTimeout(flushTimer);
  flushTimer = null;
  const keys = Object.keys(pendingWrites);
  if (!keys.length) return;
  const batch = {};
  for (const k of keys) {
    batch[k] = pendingWrites[k];
    delete pendingWrites[k];
  }
  try {
    void chrome.storage.local.set(batch).catch(() => {});
  } catch {
    // Storage unavailable (extension reloaded): the mirror still serves this page.
  }
}

function queueWrite(key, raw) {
  pendingWrites[key] = raw;
  flushTimer ??= setTimeout(flushWrites, FLUSH_DELAY_MS);
}

try {
  // Keeps the mirror right when the popup clears the cache or another tab writes.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [key, change] of Object.entries(changes)) {
      if (!isMirrored(key)) continue;
      if (typeof change.newValue === "string") mirror.set(key, change.newValue);
      else mirror.delete(key);
    }
  });
  window.addEventListener("pagehide", flushWrites);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushWrites();
  });
} catch {
  // Not in a page context: nothing to keep in sync.
}

/** Loads the dub / home / poster caches into memory. Safe to call repeatedly. */
export function hydrateCache() {
  hydrating ??= (async () => {
    try {
      const all = await chrome.storage.local.get(null);
      for (const [key, raw] of Object.entries(all)) {
        if (key.startsWith(LEGACY_HOME_PREFIX)) legacyKeys.push(key);
        // Anything written during hydration is newer than what was read.
        else if (isMirrored(key) && typeof raw === "string" && !mirror.has(key)) {
          mirror.set(key, raw);
        }
      }
    } catch {
      // Starts empty; entries are simply fetched again.
    }
  })();
  return hydrating;
}

/** Synchronous cache read. Call after `await hydrateCache()`. */
export function readCacheSync(key, ttlMs = DEFAULT_CACHE_TTL_MS) {
  const entry = parseCacheEntry(mirror.get(key));
  if (!entry) return null;
  if (Date.now() - entry.timestamp > ttlMs) return null;
  try {
    return JSON.parse(entry.valuePart);
  } catch {
    return null;
  }
}

/** Synchronous cache write; persisted to storage in the background. */
export function writeCacheSync(key, value) {
  const raw = makeCacheEntry(value);
  mirror.set(key, raw);
  queueWrite(key, raw);
}

export async function readCache(key, ttlMs = DEFAULT_CACHE_TTL_MS) {
  if (isMirrored(key)) {
    await hydrateCache();
    return readCacheSync(key, ttlMs);
  }
  const raw = await storage.get(key);
  const entry = parseCacheEntry(raw);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > ttlMs) return null;
  try {
    return JSON.parse(entry.valuePart);
  } catch {
    return null;
  }
}

export async function writeCache(key, value) {
  if (isMirrored(key)) {
    writeCacheSync(key, value);
    return;
  }
  return storage.set(key, makeCacheEntry(value));
}

export const epCacheKey = (epSession) => `${EP_PREFIX}${epSession}`;
export const homeCacheKey = (animeSession) => `${HOME_PREFIX}${animeSession}`;
export const posterCacheKey = (animeSession) => `${POSTER_PREFIX}${animeSession}`;

export async function gcDubCache(ttlMs = DEFAULT_CACHE_TTL_MS) {
  await hydrateCache();

  const staleKeys = [...legacyKeys];
  legacyKeys = [];
  const now = Date.now();

  for (const [key, raw] of mirror) {
    // Poster URLs almost never change, so they live much longer than dub results.
    const limit = key.startsWith(POSTER_PREFIX) ? POSTER_TTL_MS : ttlMs;
    const entry = parseCacheEntry(raw);
    if (!entry || now - entry.timestamp > limit) {
      staleKeys.push(key);
      mirror.delete(key);
    }
  }

  if (staleKeys.length) {
    await chrome.storage.local.remove(staleKeys);
  }
}

export async function clearDubCache() {
  await hydrateCache();
  const all = [...mirror.keys(), ...legacyKeys];
  mirror.clear();
  legacyKeys = [];
  if (all.length) await chrome.storage.local.remove(all);
}
