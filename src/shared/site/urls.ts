/**
 * @fileoverview Reads and builds animepahe addresses.
 */

/** The kinds of page the extension treats differently. */
export type PageType = 'home' | 'episodeList' | 'player' | 'other';

/** The order of an episode list request. */
export type ReleaseSort = 'episode_asc' | 'episode_desc';

const PLAY_PATH = /^\/play\/([^/]+)\/([^/]+)\/?$/;
const ANIME_PATH = /^\/anime\/([^/]+)\/?$/;
const SESSION_AT_END = /\/anime\/([0-9a-fA-F-]{8,36})\/?$/;

/** Words that follow `/anime/` without being a session. */
const RESERVED = new Set([
  'genre',
  'theme',
  'demographic',
  'season',
  'studio',
  'index',
  'anime',
  'browse',
  'type',
  'airing',
  'completed',
]);

/** Classifies a path such as `location.pathname`. */
export function getPageType(path: string): PageType {
  if (path === '' || path === '/') return 'home';
  if (ANIME_PATH.test(path)) return 'episodeList';
  if (PLAY_PATH.test(path)) return 'player';
  return 'other';
}

/** Returns the sessions named in a play or anime path. */
export function parseSessions(
  path: string,
): {animeSession: string; epSession?: string} | undefined {
  const play = PLAY_PATH.exec(path);
  if (play) return {animeSession: play[1]!, epSession: play[2]!};
  const anime = ANIME_PATH.exec(path);
  return anime ? {animeSession: anime[1]!} : undefined;
}

/** Returns the anime session a link points to, or an empty string. */
export function extractAnimeSession(href: string): string {
  const path = href.trim().replace(/[?#].*$/, '');
  const session = SESSION_AT_END.exec(path)?.[1];
  return session && !RESERVED.has(session.toLowerCase()) ? session : '';
}

/** The latest releases, as shown on the home page. */
export function airingApiPath(page: number): string {
  return `/api?m=airing&page=${page}`;
}

/** One page of an anime's episodes. */
export function releaseApiPath(
  animeSession: string,
  page: number,
  sort: ReleaseSort = 'episode_asc',
): string {
  const id = encodeURIComponent(animeSession);
  return `/api?m=release&id=${id}&sort=${sort}&page=${page}`;
}

/** A title search. */
export function searchApiPath(query: string): string {
  return `/api?m=search&q=${encodeURIComponent(query)}`;
}

/** How many releases are newer than the one with this ID. */
export function newReleaseApiPath(id: number): string {
  return `/api?m=new&id=${id}`;
}
