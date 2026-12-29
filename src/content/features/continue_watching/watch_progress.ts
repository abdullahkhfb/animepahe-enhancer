/**
 * @fileoverview Builds and updates the saved Continue Watching entries.
 */

import {
  readAnimeTitle,
  readEpisodeNumber,
  readPosterUrl,
} from '../../../shared/site/play_page.js';
import {parseSessions} from '../../../shared/site/urls.js';
import type {WatchEntry} from '../../../shared/storage/saved_data.js';

/** The parts of an entry that come from the page. */
export type EpisodeDetails = Omit<WatchEntry, 'time' | 'duration'>;

/** Describes the episode on the current play page. */
export function readEpisodeDetails(): EpisodeDetails | undefined {
  const {animeSession, epSession} = parseSessions(location.pathname) ?? {};
  if (!animeSession || !epSession) return undefined;
  // The full size poster, not the `.th` thumbnail.
  const poster = readPosterUrl(document).replace(
    /\.th\.(jpe?g|png|webp)$/i,
    '.$1',
  );
  return {
    animeSession,
    epSession,
    animeTitle: readAnimeTitle(document) || document.title || 'Unknown Anime',
    epNumber: readEpisodeNumber(document) ?? '?',
    thumbnailUrl: poster,
    posterUrl: poster,
    playUrl: location.href,
  };
}

/**
 * Returns the list with `entry` first, replacing any entry for the same show
 * and keeping images saved earlier.
 */
export function upsertEntry(
  list: WatchEntry[],
  entry: WatchEntry,
  snapshot: string | undefined,
  maxEntries: number,
): WatchEntry[] {
  const previous = list.find(
    item =>
      item.animeSession === entry.animeSession &&
      item.epSession === entry.epSession,
  );
  const next = {...entry};
  next.posterUrl ||= previous?.posterUrl ?? '';
  if (snapshot) {
    next.thumbnailUrl = snapshot;
    next.thumbKind = 'episode';
  } else if (previous?.thumbKind) {
    next.thumbnailUrl = previous.thumbnailUrl;
    next.thumbKind = previous.thumbKind;
  }
  const others = list.filter(item => item.animeSession !== entry.animeSession);
  return [next, ...others].slice(0, maxEntries);
}
