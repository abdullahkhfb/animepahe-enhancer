/**
 * @fileoverview Reads the site's lists: episode cards with their pagination,
 * and the anime index.
 */

import {toLibraryKey} from '../titles/title_matching.js';
import {INDEX_SELECTORS, LISTING_SELECTORS} from './selectors.js';
import {extractAnimeSession} from './urls.js';

/** One episode card. Cards on an anime page have no title or ID. */
export interface EpisodeCard {
  playPath: string;
  snapshotUrl: string;
  /** A string because it can be a range, such as `5-6`. */
  episode: string;
  animeId?: number;
  animeTitle?: string;
  isCompleted: boolean;
}

const EPISODE_IN_TEXT = /Episode\s+(\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?)/g;

/** The last match, since a title may itself contain "Episode 2". */
function readEpisode(text: string): string {
  return [...text.matchAll(EPISODE_IN_TEXT)].pop()?.[1] ?? '';
}

export function readEpisodeCards(root: ParentNode): EpisodeCard[] {
  const cards = root.querySelectorAll<HTMLElement>(LISTING_SELECTORS.card);
  return [...cards].flatMap(card => {
    const link = card.querySelector(LISTING_SELECTORS.playLink);
    const playPath = link?.getAttribute('href');
    if (!playPath) return [];
    const image = card.querySelector(LISTING_SELECTORS.snapshot);
    const title = card.querySelector(LISTING_SELECTORS.animeTitle);
    const animeId = Number(card.dataset['id']) || undefined;
    return {
      playPath,
      snapshotUrl: image?.getAttribute('src') ?? '',
      // Completed series show a check mark instead of the number.
      episode: readEpisode(
        `${image?.getAttribute('alt') ?? ''} ${link?.textContent ?? ''}`,
      ),
      animeId,
      animeTitle: title?.textContent?.trim(),
      isCompleted: !!card.querySelector(LISTING_SELECTORS.completedMark),
    };
  });
}

/** Where a paginated list is, and which directions it can go. */
export function readPagination(root: ParentNode): {
  currentPage: number;
  hasPrevious: boolean;
  hasNext: boolean;
} {
  const current = root.querySelector(LISTING_SELECTORS.currentPage);
  return {
    currentPage: parseInt(current?.textContent ?? '', 10) || 1,
    hasPrevious: !!root.querySelector(LISTING_SELECTORS.previousPage),
    hasNext: !!root.querySelector(LISTING_SELECTORS.nextPage),
  };
}

/** One anime in the index. */
export interface AnimeEntry {
  session: string;
  title: string;
  /** The key the library and followed shows are saved under. */
  nt: string;
  disc: string;
  href: string;
}

const DISC = /^(BD|DVD)$/i;

function readDisc(root: Element): string {
  const badges = [...root.querySelectorAll(INDEX_SELECTORS.badge)];
  const texts = badges.map(badge => badge.textContent?.trim() ?? '');
  return texts.find(text => DISC.test(text))?.toUpperCase() ?? '';
}

function readEntry(
  link: Element | null,
  column?: Element,
): AnimeEntry | undefined {
  if (!link || link.closest(INDEX_SELECTORS.notContent)) return undefined;
  const session = extractAnimeSession(link.getAttribute('href') ?? '');
  if (!session) return undefined;
  const clone = link.cloneNode(true) as Element;
  let disc = readDisc(clone);
  clone.querySelectorAll(INDEX_SELECTORS.badge).forEach(b => b.remove());
  const title = (link.getAttribute('title') || clone.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return undefined;
  if (!disc && column) disc = readDisc(column);
  const nt = toLibraryKey(title);
  return {session, title, nt, disc, href: `/anime/${session}`};
}

/** Reads the anime index or a filtered list, keyed by session. */
export function parseAnimeIndex(root: ParentNode): Map<string, AnimeEntry> {
  const found = new Map<string, AnimeEntry>();
  const add = (entry: AnimeEntry | undefined) => {
    if (entry && !found.has(entry.session)) found.set(entry.session, entry);
  };
  for (const column of root.querySelectorAll(INDEX_SELECTORS.column)) {
    const first = column.children[0];
    const link =
      first?.tagName === 'A' ? first : column.querySelector('a[href]');
    add(readEntry(link, column));
  }
  if (found.size) return found;
  // In case the layout changes: any link to an anime page.
  for (const link of root.querySelectorAll(INDEX_SELECTORS.animeLink)) {
    add(readEntry(link));
  }
  return found;
}
