/**
 * @fileoverview Finds the AniDB ID of an anime, which the timestamps are listed
 * under: AniList matches the title, then relations.yuna.moe maps the ID.
 */

import {readCache, writeCache} from '../../../shared/storage/expiring_cache.js';
import {STORAGE_PREFIXES} from '../../../shared/storage/storage_keys.js';
import {
  editDistance,
  toTimestampKey,
} from '../../../shared/titles/title_matching.js';

const ANILIST_URL = 'https://graphql.anilist.co';
const RELATIONS_URL = 'https://relations.yuna.moe/api/ids';
const MINIMUM_SIMILARITY = 0.5;

const SEARCH_QUERY = `
query ($q: String) {
  Page(perPage: 8) {
    media(search: $q, type: ANIME, sort: SEARCH_MATCH) {
      id
      idMal
      title { romaji english }
      synonyms
    }
  }
}`.trim();

/** An AniList search result. */
export interface AniListMedia {
  id: number;
  idMal?: number | null;
  title?: {romaji?: string | null; english?: string | null};
  synonyms?: string[];
}

/** The IDs as cached. */
interface AnimeIds {
  anidbId: number | null;
  anilistId?: number;
  idMal?: number | null;
}

function similarity(first: string, second: string): number {
  if (!first || !second) return 0;
  if (first === second) return 1;
  if (first.includes(second) || second.includes(first)) return 0.9;
  const longest = Math.max(first.length, second.length);
  return 1 - editDistance(first, second) / longest;
}

/** The result whose title or synonym is closest, if close enough. */
export function pickMatch(
  title: string,
  results: AniListMedia[],
): AniListMedia | undefined {
  const wanted = toTimestampKey(title);
  let best: AniListMedia | undefined;
  let bestScore = MINIMUM_SIMILARITY;
  for (const media of results) {
    const names = [
      media.title?.english,
      media.title?.romaji,
      ...(media.synonyms ?? []),
    ];
    for (const name of names) {
      if (!name || name.length < 2) continue;
      const score = similarity(wanted, toTimestampKey(name));
      if (score > bestScore || (!best && score === bestScore)) {
        best = media;
        bestScore = score;
      }
    }
  }
  return best;
}

async function searchAniList(title: string): Promise<AniListMedia[]> {
  const response = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify({query: SEARCH_QUERY, variables: {q: title}}),
  });
  if (!response.ok) throw new Error(`AniList HTTP ${response.status}`);
  const body = (await response.json()) as {
    data?: {Page?: {media?: AniListMedia[]}};
  };
  return body.data?.Page?.media ?? [];
}

async function lookUpAnidbId(media: AniListMedia): Promise<number | null> {
  const sources = [
    ['anilist', media.id],
    ['myanimelist', media.idMal],
  ] as const;
  for (const [source, id] of sources) {
    if (!id) continue;
    try {
      const response = await fetch(
        `${RELATIONS_URL}?source=${source}&id=${id}`,
      );
      if (!response.ok) continue;
      const body = (await response.json()) as {anidb?: number} | null;
      if (body?.anidb) return body.anidb;
    } catch {
      // Try the next source.
    }
  }
  return null;
}

export async function resolveAnidbId(
  animeSession: string,
  title: string,
  ttlMs: number,
): Promise<number | null> {
  const key = `${STORAGE_PREFIXES.animeIds}v1_${animeSession}`;
  const cached = (await readCache(key, ttlMs)) as AnimeIds | undefined;
  if (cached?.anidbId) return cached.anidbId;

  const media = pickMatch(title, await searchAniList(title));
  const ids: AnimeIds = media
    ? {
        anidbId: await lookUpAnidbId(media),
        anilistId: media.id,
        idMal: media.idMal ?? null,
      }
    : {anidbId: null};
  await writeCache(key, ids);
  return ids.anidbId;
}
