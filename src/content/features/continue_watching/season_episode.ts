/**
 * @fileoverview The site can number a later season on from the earlier ones,
 * such as 25 to 48. These turn that into the number within the season.
 */

import {fetchReleases} from '../../../shared/site/api_client.js';
import type {WatchEntry} from '../../../shared/storage/saved_data.js';
import {loadWatchList, saveWatchList} from '../../../shared/storage/storage.js';

/** The episode number to show for an entry. */
export function seasonEpisode({epNumber, firstEpisode}: WatchEntry): string {
  const number = Number(epNumber);
  const offset = (firstEpisode ?? 1) - 1;
  return offset > 0 && number > offset ? String(number - offset) : epNumber;
}

/**
 * Looks up the first episode number for entries saved without it. Returns true
 * if the list changed.
 */
export async function resolveFirstEpisodes(): Promise<boolean> {
  // Episode 1 needs no lookup: nothing was numbered before it.
  const missing = (await loadWatchList()).filter(
    entry => entry.firstEpisode === undefined && Number(entry.epNumber) > 1,
  );
  const found = new Map<string, number>();
  for (const {animeSession} of missing) {
    try {
      const {data} = await fetchReleases(animeSession, 1, 'episode_asc', {
        maxRetries: 1,
      });
      if (data[0]) found.set(animeSession, Number(data[0].episode));
    } catch {
      // Try again on the next visit.
    }
  }
  if (!found.size) return false;
  // Read again: playback may have saved progress during the lookup.
  const list = (await loadWatchList()).map(entry => {
    const firstEpisode = found.get(entry.animeSession);
    return firstEpisode === undefined ? entry : {...entry, firstEpisode};
  });
  await saveWatchList(list);
  return true;
}
