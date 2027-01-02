/**
 * @fileoverview Shows on each home page card how much of the show is dubbed.
 */

import {LISTING_SELECTORS} from '../../../shared/site/selectors.js';
import {extractAnimeSession} from '../../../shared/site/urls.js';
import {getDubStats} from './audio_lookup.js';
import {showPill} from '../../ui/pill.js';
import {scanChip, showBadge} from './badge_element.js';

/** Popup choices for the scan. */
export interface ScanOptions {
  batchSize: number;
  ttlMs: number;
  isStopped: () => boolean;
}

/** Each card is claimed, so overlapping scans don't repeat it. */
const claimed = new WeakSet<Element>();

export async function scanHomeCards({
  batchSize,
  ttlMs,
  isStopped,
}: ScanOptions): Promise<void> {
  const cards = [...document.querySelectorAll(LISTING_SELECTORS.card)].filter(
    card => !claimed.has(card),
  );
  cards.forEach(card => claimed.add(card));
  let done = 0;
  for (let i = 0; i < cards.length && !isStopped(); i += batchSize) {
    await Promise.all(
      cards.slice(i, i + batchSize).map(async card => {
        const link = card.querySelector(LISTING_SELECTORS.animeTitle);
        const session = extractAnimeSession(link?.getAttribute('href') ?? '');
        const snapshot = card.querySelector('.episode-snapshot');
        if (!session || !snapshot) return;
        const chip = scanChip();
        snapshot.append(chip);
        showPill({
          icon: 'spinner',
          text: `Scanning dubs ${done + 1} of ${cards.length}`,
          detail: link?.textContent?.trim(),
        });
        try {
          const stats = await getDubStats(session, ttlMs);
          if (!isStopped() && !snapshot.querySelector('.ape-dub-badge')) {
            snapshot.append(showBadge(stats));
          }
        } catch {
          // Try this card again on the next scan.
          claimed.delete(card);
        } finally {
          chip.remove();
          done++;
        }
      }),
    );
  }
  if (cards.length && !isStopped()) {
    showPill({icon: 'check', text: 'Home scan complete', autohideMs: 4000});
  }
}

/** So a restarted scan badges the cards again. */
export function releaseCards(): void {
  document
    .querySelectorAll(LISTING_SELECTORS.card)
    .forEach(card => claimed.delete(card));
}
