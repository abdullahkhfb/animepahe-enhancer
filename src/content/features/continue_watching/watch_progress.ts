/**
 * @fileoverview Builds and updates the saved Continue Watching entries.
 */

import {
  readAdjacentEpisodes,
  readAnimeTitle,
  readEpisodeNumber,
  readListedEpisodes,
  readPosterUrl,
} from '../../../shared/site/play_page.js';
import {parseSessions} from '../../../shared/site/urls.js';
import type {WatchEntry} from '../../../shared/storage/saved_data.js';
import {toLibraryKey} from '../../../shared/titles/title_matching.js';

/** The player can stop a moment short of the reported length. */
const END_MARGIN_SECONDS = 5;

/** True once the episode has been watched to the end. */
export function isFinished({time, duration}: Progressed): boolean {
  return duration > 0 && duration - time <= END_MARGIN_SECONDS;
}

type Progressed = Pick<WatchEntry, 'time' | 'duration'>;

type Show = Pick<WatchEntry, 'animeSession' | 'animeTitle'>;
type Episode = Show & Pick<WatchEntry, 'epSession' | 'epNumber'>;

/** The site's IDs change over time, so the title counts as well. */
export function isSameShow(first: Show, second: Show): boolean {
  return (
    first.animeSession === second.animeSession ||
    toLibraryKey(first.animeTitle) === toLibraryKey(second.animeTitle)
  );
}

export function isSameEpisode(first: Episode, second: Episode): boolean {
  if (!isSameShow(first, second)) return false;
  if (first.epSession === second.epSession) return true;
  return first.epNumber !== '?' && first.epNumber === second.epNumber;
}

/** Keeps only the newest entry of each show. */
export function removeRepeats(list: WatchEntry[]): WatchEntry[] {
  return list.filter(
    (entry, index) =>
      list.findIndex(other => isSameShow(other, entry)) === index,
  );
}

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
  const listed = readListedEpisodes(document);
  return {
    animeSession,
    epSession,
    animeTitle: readAnimeTitle(document) || document.title || 'Unknown Anime',
    epNumber: readEpisodeNumber(document) ?? '?',
    thumbnailUrl: poster,
    posterUrl: poster,
    playUrl: location.href,
    ...(listed.length ? {firstEpisode: Math.min(...listed)} : {}),
  };
}

/** The entry to offer once this episode is over, if there is another. */
export function readNextEpisode(
  finished: EpisodeDetails,
): WatchEntry | undefined {
  const {next} = readAdjacentEpisodes(document);
  const url = next ? new URL(next, location.href) : undefined;
  const epSession = url && parseSessions(url.pathname)?.epSession;
  if (!url || !epSession) return undefined;
  const listed = [...document.querySelectorAll('#scrollArea a')].find(
    link => new URL(link.getAttribute('href') ?? '', url).href === url.href,
  );
  const number =
    /\d+(?:\.\d+)?/.exec(listed?.textContent ?? '')?.[0] ??
    String(Math.floor(Number(finished.epNumber)) + 1);
  return {
    ...finished,
    epSession,
    epNumber: number,
    // The poster until this episode's own image is looked up.
    thumbnailUrl: finished.posterUrl,
    playUrl: url.href,
    time: 0,
    duration: 0,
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
  const previous = list.find(item => isSameEpisode(item, entry));
  const next = {...entry};
  next.posterUrl ||= previous?.posterUrl ?? '';
  if (snapshot) {
    next.thumbnailUrl = snapshot;
    next.thumbKind = 'episode';
  } else if (previous?.thumbKind) {
    next.thumbnailUrl = previous.thumbnailUrl;
    next.thumbKind = previous.thumbKind;
  }
  const others = list.filter(item => !isSameShow(item, entry));
  return [next, ...others].slice(0, maxEntries);
}
