/**
 * @fileoverview Shapes of the data users have saved, and readers that accept
 * whatever storage returns. Property names are the stored names.
 */

/** One show in Continue Watching. */
export interface WatchEntry {
  animeSession: string;
  epSession: string;
  animeTitle: string;
  epNumber: string;
  thumbnailUrl: string;
  posterUrl: string;
  playUrl: string;
  time: number;
  duration: number;
  thumbKind?: string;
  /** The lowest episode number the site lists for this season. */
  firstEpisode?: number;
}

/** A show the user follows for new episodes. */
export interface FollowedShow {
  session: string;
  title: string;
  lastAt: number;
  lastEp: number;
}

/** A new episode notice. */
export interface FeedItem {
  nt: string;
  title: string;
  session: string;
  epSession: string;
  episode: number;
  at: number;
  read: boolean;
}

/** Followed shows and their notices. `follow` is keyed by library key. */
export interface NotifyState {
  v: 1;
  follow: Record<string, FollowedShow>;
  feed: FeedItem[];
  checkedAt: number;
}

/** Poster URL and save time, keyed by library key. */
export interface PosterStore {
  v: 1;
  d: Record<string, [url: string, savedAt: number]>;
}

/** Where the user left the Browse page. */
export interface BrowseViewState {
  qs: string;
}

/** Where the user left the Schedule page. */
export interface ScheduleViewState {
  lib: boolean;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

/** Reads the watch list, which is saved as a JSON string. */
export function parseWatchList(raw: unknown): WatchEntry[] {
  if (typeof raw !== 'string') return [];
  try {
    const list: unknown = JSON.parse(raw);
    // Entries are kept whole, so fields this version ignores survive a save.
    return Array.isArray(list) ? (list.filter(isRecord) as never) : [];
  } catch {
    return [];
  }
}

/** Reads the saved library: a list of library keys. */
export function parseLibrary(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((key): key is string => typeof key === 'string');
}

/** Reads followed shows, always returning a well formed state. */
export function parseNotifyState(raw: unknown): NotifyState {
  const state: NotifyState = {v: 1, follow: {}, feed: [], checkedAt: 0};
  if (!isRecord(raw)) return state;
  const follow = isRecord(raw['follow']) ? raw['follow'] : {};
  for (const [key, show] of Object.entries(follow)) {
    if (!isRecord(show)) continue;
    const {session, title} = show;
    if (typeof session !== 'string' || typeof title !== 'string') continue;
    state.follow[key] = {
      session,
      title,
      lastAt: Number(show['lastAt']) || 0,
      lastEp: Number(show['lastEp']) || 0,
    };
  }
  for (const item of Array.isArray(raw['feed']) ? raw['feed'] : []) {
    if (!isRecord(item)) continue;
    const {epSession} = item;
    const episode = Number(item['episode']);
    if (typeof epSession !== 'string' || !Number.isFinite(episode)) continue;
    state.feed.push({
      nt: String(item['nt'] ?? ''),
      title: String(item['title'] ?? ''),
      session: String(item['session'] ?? ''),
      epSession,
      episode,
      at: Number(item['at']) || 0,
      read: item['read'] === true,
    });
  }
  state.checkedAt = Number(raw['checkedAt']) || 0;
  return state;
}
