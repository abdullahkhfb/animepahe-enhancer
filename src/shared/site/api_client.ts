/**
 * @fileoverview Requests to the site's API.
 */

import {type RequestOptions, requestThrottler} from '../request_throttler.js';
import type {
  AiringEpisode,
  ApiPage,
  Release,
  SearchResult,
} from './api_types.js';
import {
  airingApiPath,
  newReleaseApiPath,
  releaseApiPath,
  type ReleaseSort,
  searchApiPath,
} from './urls.js';

/** Checks the envelope. A search with no matches has no `data`. */
export function toApiPage<T>(raw: unknown): ApiPage<T> {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('The API response is not an object');
  }
  const page = raw as Partial<ApiPage<T>>;
  if (page.data !== undefined && !Array.isArray(page.data)) {
    throw new Error('The API response data is not a list');
  }
  return {
    total: page.total ?? 0,
    per_page: page.per_page ?? 0,
    current_page: page.current_page ?? 1,
    last_page: page.last_page ?? 1,
    data: page.data ?? [],
  };
}

async function fetchPage<T>(
  path: string,
  options?: RequestOptions,
): Promise<ApiPage<T>> {
  return toApiPage<T>(await requestThrottler.fetchJson(path, options));
}

export function fetchAiring(
  page: number,
  options?: RequestOptions,
): Promise<ApiPage<AiringEpisode>> {
  return fetchPage(airingApiPath(page), options);
}

export function fetchReleases(
  animeSession: string,
  page: number,
  sort?: ReleaseSort,
  options?: RequestOptions,
): Promise<ApiPage<Release>> {
  return fetchPage(releaseApiPath(animeSession, page, sort), options);
}

export function searchAnime(
  query: string,
  options?: RequestOptions,
): Promise<ApiPage<SearchResult>> {
  return fetchPage(searchApiPath(query), options);
}

export async function fetchNewCount(id: number): Promise<number> {
  const raw = await requestThrottler.fetchJson(newReleaseApiPath(id));
  return Number((raw as {count?: unknown} | null)?.count) || 0;
}
