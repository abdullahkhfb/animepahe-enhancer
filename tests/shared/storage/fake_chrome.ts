/**
 * @fileoverview An in-memory stand-in for `chrome.storage`, for tests.
 */

import {vi} from 'vitest';

/** Installs the stand-in and returns its contents. */
export function installFakeChrome(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  const local = {
    get: async (key: string | null) =>
      key === null
        ? Object.fromEntries(data)
        : data.has(key)
          ? {[key]: data.get(key)}
          : {},
    set: async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys: string[]) => {
      for (const key of keys) data.delete(key);
    },
  };
  vi.stubGlobal('chrome', {
    storage: {local, onChanged: {addListener: () => {}}},
  });
  return data;
}
