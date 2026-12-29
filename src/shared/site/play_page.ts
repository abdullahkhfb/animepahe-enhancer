/**
 * @fileoverview Reads the play page. The server sends all of its menus, so
 * nothing here waits for the site's scripts except the player's address.
 */

import {findEpisodeNumber} from '../titles/episode_number.js';
import {PLAY_SELECTORS} from './selectors.js';

/** One entry in the release menu. */
export interface PlayRelease {
  url: string;
  fansub: string;
  resolution: number;
  audio: string;
  isAv1: boolean;
  isActive: boolean;
}

function readText(root: ParentNode, selector: string): string {
  return root.querySelector(selector)?.textContent?.trim() ?? '';
}

function readHref(root: ParentNode, selector: string): string | undefined {
  return root.querySelector(selector)?.getAttribute('href') ?? undefined;
}

export function readAnimeTitle(page: Document): string {
  return readText(page, PLAY_SELECTORS.title);
}

export function readEpisodeNumber(page: Document): string | undefined {
  // Only the bare text: the link holds the title, and hidden spans say
  // "Watch" and "Online".
  const heading = page.querySelector(PLAY_SELECTORS.heading);
  const bare = [...(heading?.childNodes ?? [])]
    .filter(node => node.nodeType === 3)
    .map(node => node.textContent)
    .join(' ');
  return findEpisodeNumber(
    page.title,
    readText(page, PLAY_SELECTORS.episodeMenu),
    bare,
  );
}

/** The numbers in the episode menu, which lists every episode of the anime. */
export function readListedEpisodes(page: Document): number[] {
  const links = page.querySelectorAll(PLAY_SELECTORS.episodeLinks);
  return [...links]
    .map(link => Number(/\d+(?:\.\d+)?/.exec(link.textContent ?? '')?.[0]))
    .filter(number => Number.isFinite(number));
}

export function readPosterUrl(page: Document): string {
  const image = page.querySelector(PLAY_SELECTORS.poster);
  return image?.getAttribute('data-src') ?? image?.getAttribute('src') ?? '';
}

export function readReleases(page: Document): PlayRelease[] {
  const items = page.querySelectorAll<HTMLElement>(PLAY_SELECTORS.releases);
  return [...items].map(item => ({
    url: item.dataset['src'] ?? '',
    fansub: item.dataset['fansub'] ?? '',
    resolution: Number(item.dataset['resolution']) || 0,
    audio: item.dataset['audio'] ?? '',
    isAv1: item.dataset['av1'] === '1',
    isActive: item.classList.contains('active'),
  }));
}

/** True only for English audio: other languages aren't dubs. */
export function hasEnglishAudio(releases: PlayRelease[]): boolean {
  return releases.some(release => release.audio === 'eng');
}

/** The play paths of the neighboring episodes. */
export function readAdjacentEpisodes(page: Document): {
  previous?: string;
  next?: string;
} {
  const active = page.querySelector(PLAY_SELECTORS.activeEpisode);
  const previous =
    readHref(page, PLAY_SELECTORS.previousLink) ??
    active?.previousElementSibling?.getAttribute('href') ??
    undefined;
  const next =
    readHref(page, PLAY_SELECTORS.nextLink) ??
    active?.nextElementSibling?.getAttribute('href') ??
    undefined;
  return {previous, next};
}

export function findClickToLoad(page: Document): HTMLElement | null {
  return page.querySelector<HTMLElement>(PLAY_SELECTORS.clickToLoad);
}
