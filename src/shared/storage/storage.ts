/**
 * @fileoverview Typed access to `chrome.storage.local`.
 */

import {resolveSettings, type Settings} from '../settings/settings.js';
import {parseWatchList, type WatchEntry} from './saved_data.js';
import {STORAGE_KEYS} from './storage_keys.js';

/** Returns whatever is stored under `key`. */
export async function readValue(key: string): Promise<unknown> {
  const found: Record<string, unknown> = await chrome.storage.local.get(key);
  return found[key];
}

/** Stores `value` under `key`. */
export async function writeValue(key: string, value: unknown): Promise<void> {
  await chrome.storage.local.set({[key]: value});
}

/** Removes the given keys. */
export async function removeValues(...keys: string[]): Promise<void> {
  await chrome.storage.local.remove(keys);
}

/** Returns every stored entry whose key starts with `prefix`. */
export async function readByPrefix(
  prefix: string,
): Promise<Record<string, unknown>> {
  const all: Record<string, unknown> = await chrome.storage.local.get(null);
  return Object.fromEntries(
    Object.entries(all).filter(([key]) => key.startsWith(prefix)),
  );
}

/** Returns the saved settings merged over the defaults. */
export async function loadSettings(): Promise<Settings> {
  return resolveSettings(await readValue(STORAGE_KEYS.settings));
}

/** Saves some settings and returns the full result. */
export async function saveSettings(
  patch: Partial<Settings>,
): Promise<Settings> {
  const next = {...(await loadSettings()), ...patch};
  await writeValue(STORAGE_KEYS.settings, next);
  return next;
}

/** Returns the Continue Watching list, newest first. */
export async function loadWatchList(): Promise<WatchEntry[]> {
  return parseWatchList(await readValue(STORAGE_KEYS.watchList));
}

/** Saves the Continue Watching list. */
export async function saveWatchList(list: WatchEntry[]): Promise<void> {
  await writeValue(STORAGE_KEYS.watchList, JSON.stringify(list));
}
