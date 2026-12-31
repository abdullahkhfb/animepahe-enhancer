/**
 * @fileoverview Episode images for the cards: collected from pages as they are
 * browsed, or else looked up once.
 */

import {fetchReleases} from '../../../shared/site/api_client.js';
import {readEpisodeCards} from '../../../shared/site/listing_page.js';
import {parseSessions} from '../../../shared/site/urls.js';
import type {WatchEntry} from '../../../shared/storage/saved_data.js';
import {
  loadWatchList,
  readValue,
  saveWatchList,
  writeValue,
} from '../../../shared/storage/storage.js';
import {STORAGE_KEYS} from '../../../shared/storage/storage_keys.js';

const MAX_SNAPSHOTS = 300;
const PAGE_SIZE = 30;

export async function readSnapshots(): Promise<Record<string, string>> {
  const saved = await readValue(STORAGE_KEYS.watchSnapshots);
  return saved && typeof saved === 'object'
    ? {...(saved as Record<string, string>)}
    : {};
}

/** Saves the images of the episode cards on this page. */
export async function collectSnapshots(root: ParentNode): Promise<void> {
  const found = readEpisodeCards(root).flatMap(card => {
    const path = new URL(card.playPath, location.origin).pathname;
    const episode = parseSessions(path)?.epSession;
    return episode && card.snapshotUrl.includes('/snapshots/')
      ? [[episode, card.snapshotUrl] as const]
      : [];
  });
  if (!found.length) return;
  const saved = await readSnapshots();
  const added = found.filter(([episode, url]) => saved[episode] !== url);
  if (!added.length) return;
  for (const [episode, url] of added) saved[episode] = url;
  // Keys keep insertion order, so the oldest are dropped.
  const kept = Object.entries(saved).slice(-MAX_SNAPSHOTS);
  await writeValue(STORAGE_KEYS.watchSnapshots, Object.fromEntries(kept));
}

async function lookUpSnapshot(entry: WatchEntry): Promise<string> {
  const guess = Math.ceil(Number(entry.epNumber) / PAGE_SIZE) || 1;
  // A later season can be numbered on from the first, so page 1 is tried too.
  for (const page of new Set([guess, 1])) {
    const {data} = await fetchReleases(
      entry.animeSession,
      page,
      'episode_asc',
      {maxRetries: 1},
    );
    const match = data.find(release => release.session === entry.epSession);
    if (match) return match.snapshot;
  }
  return '';
}

function withImage(entry: WatchEntry, url: string): WatchEntry {
  if (!url) return {...entry, thumbKind: 'poster'};
  return {
    ...entry,
    posterUrl: entry.posterUrl || entry.thumbnailUrl,
    thumbnailUrl: url,
    thumbKind: 'episode',
  };
}

/**
 * Gives entries their episode image, looking up at most one per visit.
 * Returns true if the list changed.
 */
export async function resolveThumbnails(): Promise<boolean> {
  const list = await loadWatchList();
  const snapshots = await readSnapshots();
  const images = new Map<string, string>();
  for (const entry of list) {
    const url = snapshots[entry.epSession];
    if (url && url !== entry.thumbnailUrl) images.set(entry.epSession, url);
  }
  const missing = list.find(
    entry => !entry.thumbKind && !snapshots[entry.epSession],
  );
  if (missing) {
    try {
      images.set(missing.epSession, await lookUpSnapshot(missing));
    } catch {
      // Try again on the next visit.
    }
  }
  if (!images.size) return false;
  // Read again: playback may have saved progress during the lookup.
  const current = (await loadWatchList()).map(entry => {
    const url = images.get(entry.epSession);
    return url === undefined ? entry : withImage(entry, url);
  });
  await saveWatchList(current);
  return true;
}
