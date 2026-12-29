/**
 * @fileoverview Intro and outro times from the open-anime-timestamps project.
 */

import type {SkipRanges, TimeRange} from '../../../shared/messages.js';
import {readValue, writeValue} from '../../../shared/storage/storage.js';
import {
  STORAGE_KEYS,
  TIMESTAMPS_DATABASE,
} from '../../../shared/storage/storage_keys.js';
import {readRecord, writeRecord} from './indexed_db.js';

const TIMESTAMPS_URL =
  'https://raw.githubusercontent.com/Ellivers/open-anime-timestamps/master/timestamps.json';

/** The downloaded file, as saved in IndexedDB. */
interface SavedFile {
  text: string;
  etag?: string | null;
  fetchedAt: number;
}

/** Also kept in `chrome.storage`, where the popup can read it. */
interface FileDetails {
  fetchedAt: number;
  sizeBytes: number;
  etag?: string | null;
}

interface RawRange {
  start?: unknown;
  end?: unknown;
}

interface RawEpisode {
  episode_number?: unknown;
  opening?: RawRange;
  ending?: RawRange;
  recap?: RawRange;
}

type Database = Record<string, RawEpisode[] | undefined>;

/** Lengths to assume when a range has no end. */
export interface DefaultLengths {
  intro: number;
  outro: number;
}

let parsed: Database | undefined;

function toRange(
  raw: RawRange | undefined,
  defaultLength: number,
): TimeRange | null {
  if (!raw) return null;
  const start = Number(raw.start);
  let end: number | null = Number(raw.end);
  if (!Number.isFinite(start) || start < 0) return null;
  if (!Number.isFinite(end) || end < 0) {
    end = defaultLength > 0 ? start + defaultLength : null;
  }
  return end !== null && end <= start ? null : {start, end};
}

/**
 * The site can number a later season on from the earlier one, such as 25 to 48,
 * while the timestamps number it from 1. Returns the number to look up.
 */
export function toSeasonEpisode(
  episodes: RawEpisode[],
  episodeNumber: number,
  listed: number[],
): number {
  const first = Math.min(...listed);
  if (!listed.length || first <= 1) return episodeNumber;
  const last = Math.max(...episodes.map(item => Number(item.episode_number)));
  // An entry that also covers the earlier season has higher numbers than this.
  const countsFromOne = last <= listed.length || last < first;
  return countsFromOne ? episodeNumber - first + 1 : episodeNumber;
}

/** The ranges of one episode, or undefined if none are listed. */
export function findRanges(
  episodes: RawEpisode[] | undefined,
  episodeNumber: string,
  lengths: DefaultLengths,
  listed: number[] = [],
): SkipRanges | undefined {
  if (!episodes) return undefined;
  const wanted = toSeasonEpisode(episodes, Number(episodeNumber), listed);
  const episode = episodes.find(item => Number(item.episode_number) === wanted);
  if (!episode) return undefined;
  const ranges = {
    intro: toRange(episode.opening, lengths.intro),
    outro: toRange(episode.ending, lengths.outro),
    recap: toRange(episode.recap, 0),
  };
  return ranges.intro || ranges.outro ? ranges : undefined;
}

async function download(saved: SavedFile | undefined): Promise<SavedFile> {
  const headers: Record<string, string> = {Accept: 'application/json'};
  if (saved?.etag) headers['If-None-Match'] = saved.etag;
  const response = await fetch(TIMESTAMPS_URL, {headers});
  const isUnchanged = response.status === 304 && !!saved;
  if (!response.ok && !isUnchanged) {
    throw new Error(`HTTP ${response.status} fetching timestamps`);
  }
  const file: SavedFile = {
    text: isUnchanged ? saved.text : await response.text(),
    etag: response.headers.get('etag') ?? saved?.etag,
    fetchedAt: Date.now(),
  };
  await writeRecord(TIMESTAMPS_DATABASE.key, file);
  const details: FileDetails = {
    fetchedAt: file.fetchedAt,
    sizeBytes: file.text.length,
    etag: file.etag,
  };
  await writeValue(STORAGE_KEYS.timestampsMeta, details);
  return file;
}

/** Returns the database, downloading it again once it is too old. */
export async function loadDatabase(
  refreshHours: number,
  onDownload: () => void,
): Promise<Database> {
  if (parsed) return parsed;
  let file = (await readRecord(TIMESTAMPS_DATABASE.key)) as
    SavedFile | undefined;
  // Removed when the popup clears the cache, which forces a download.
  const details = (await readValue(STORAGE_KEYS.timestampsMeta)) as
    FileDetails | undefined;
  const age = Date.now() - (details?.fetchedAt ?? 0);
  if (!file?.text || !details || age > refreshHours * 60 * 60 * 1000) {
    onDownload();
    try {
      file = await download(file);
    } catch (error) {
      if (!file?.text) throw error;
      console.warn('[animepahe-enhancer] Using older skip data:', error);
    }
  }
  parsed = JSON.parse(file.text) as Database;
  return parsed;
}
