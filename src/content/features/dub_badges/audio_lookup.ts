/**
 * @fileoverview Which episodes have English audio, from the release list.
 */

import {fetchReleases} from '../../../shared/site/api_client.js';
import type {Release} from '../../../shared/site/api_types.js';
import {readCache, writeCache} from '../../../shared/storage/expiring_cache.js';
import {STORAGE_PREFIXES} from '../../../shared/storage/storage_keys.js';

/** How much of a show is dubbed, as cached. */
export interface DubStats {
  dubs: number;
  total: number;
}

export function isDubbed({audio, title}: Release): boolean {
  return audio === 'eng' && !/\bsub(?:bed|s)?\b/i.test(title ?? '');
}

/** How many leading episodes of a page reach the last dubbed one. */
function dubbedUpTo(releases: Release[]): number {
  return releases.map(isDubbed).lastIndexOf(true) + 1;
}

/** Every episode of a show, for badging each card. */
export async function fetchAllReleases(
  animeSession: string,
): Promise<Release[]> {
  const first = await fetchReleases(animeSession, 1);
  const rest = await Promise.all(
    Array.from({length: first.last_page - 1}, (_, index) =>
      fetchReleases(animeSession, index + 2),
    ),
  );
  return [first, ...rest].flatMap(page => page.data);
}

/**
 * Counts dubbed episodes with few requests: dubs run from the first episode,
 * so the last dubbed page can be found by halving.
 */
export async function countDubs(animeSession: string): Promise<DubStats> {
  const first = await fetchReleases(animeSession, 1);
  const {data, total, last_page: lastPage} = first;
  const onFirst = dubbedUpTo(data);
  if (onFirst < data.length || lastPage <= 1) {
    return {dubs: onFirst, total: total || data.length};
  }
  let low = 1;
  let high = lastPage + 1;
  let lowPage = data;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    const page = (await fetchReleases(animeSession, middle)).data;
    if (page[0] && isDubbed(page[0])) {
      low = middle;
      lowPage = page;
    } else {
      high = middle;
    }
  }
  return {dubs: (low - 1) * data.length + dubbedUpTo(lowPage), total};
}

const running = new Map<string, Promise<DubStats>>();

/** Cached counts; the same show is only looked up once at a time. */
export async function getDubStats(
  animeSession: string,
  ttlMs: number,
): Promise<DubStats> {
  const key = `${STORAGE_PREFIXES.homeDub}${animeSession}`;
  const cached = (await readCache(key, ttlMs)) as DubStats | undefined;
  if (cached) return cached;
  let lookup = running.get(animeSession);
  if (!lookup) {
    lookup = countDubs(animeSession)
      .then(async stats => {
        await writeCache(key, stats);
        return stats;
      })
      .finally(() => running.delete(animeSession));
    running.set(animeSession, lookup);
  }
  return lookup;
}
