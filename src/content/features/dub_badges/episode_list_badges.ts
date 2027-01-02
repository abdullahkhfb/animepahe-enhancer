/**
 * @fileoverview Badges each episode card on an anime's page. The site has just
 * requested the episodes it shows, so its response is read back rather than
 * requested again.
 */

import type {ApiPage, Release} from '../../../shared/site/api_types.js';
import {readSiteResponse} from '../../../shared/site/resource_cache.js';
import {LISTING_SELECTORS} from '../../../shared/site/selectors.js';
import {parseSessions} from '../../../shared/site/urls.js';
import {showPill} from '../../ui/pill.js';
import {fetchAllReleases, isDubbed} from './audio_lookup.js';
import {episodeBadge, scanChip, summaryBadge} from './badge_element.js';

/** How old the site's own request may be and still be read back. */
const MAX_AGE_MS = 60_000;

interface Card {
  snapshot: Element;
  episode: string;
}

/** The cards on screen that have no badge yet. */
function findUnmarkedCards(): Card[] {
  const cards = [...document.querySelectorAll(LISTING_SELECTORS.card)];
  return cards.flatMap(card => {
    const snapshot = card.querySelector('.episode-snapshot');
    if (!snapshot || snapshot.querySelector('.ape-dub-badge')) return [];
    const link = card.querySelector(LISTING_SELECTORS.playLink);
    const url = new URL(link?.getAttribute('href') ?? '', location.href);
    const episode = parseSessions(url.pathname)?.epSession;
    return episode ? [{snapshot, episode}] : [];
  });
}

/** Such as `Episodes 25 to 48`. */
function describe(releases: Release[]): string {
  const numbers = releases.map(release => Number(release.episode));
  const [first, last] = [Math.min(...numbers), Math.max(...numbers)];
  return first === last ? `Episode ${first}` : `Episodes ${first} to ${last}`;
}

/** The page of episodes the site last asked for. */
async function readSitePage(
  animeSession: string,
): Promise<ApiPage<Release> | undefined> {
  const found = await readSiteResponse(
    entry =>
      entry.name.includes('m=release') &&
      entry.name.includes(`id=${animeSession}`),
    {maxAgeMs: MAX_AGE_MS},
  );
  const page = found?.data as ApiPage<Release> | undefined;
  return Array.isArray(page?.data) ? page : undefined;
}

/** Keeps what has been learned about one show between redraws. */
export class EpisodeListBadges {
  private readonly audio = new Map<string, boolean>();
  private total = 0;
  private isScanning = false;

  constructor(
    private readonly animeSession: string,
    private readonly isStopped: () => boolean,
  ) {}

  /** Badges new cards. Safe to call on every change to the page. */
  async update(): Promise<void> {
    if (this.isScanning) return;
    const cards = findUnmarkedCards();
    if (!cards.length) {
      this.addSummary();
      return;
    }
    this.isScanning = true;
    for (const {snapshot} of cards) {
      if (!snapshot.querySelector('.ape-dub-spin')) snapshot.append(scanChip());
    }
    try {
      await this.learn(cards);
      if (!this.isStopped()) this.mark(cards);
    } finally {
      cards.forEach(({snapshot}) =>
        snapshot.querySelector('.ape-dub-spin')?.remove(),
      );
      this.isScanning = false;
    }
  }

  private remember(releases: Release[]): void {
    for (const release of releases) {
      this.audio.set(release.session, isDubbed(release));
    }
  }

  private knows(cards: Card[]): boolean {
    return cards.every(card => this.audio.has(card.episode));
  }

  private report(detail: string): void {
    showPill({icon: 'spinner', text: 'Scanning dubs', detail});
  }

  private async learn(cards: Card[]): Promise<void> {
    if (!this.knows(cards)) {
      this.report('the episodes shown');
      const page = await readSitePage(this.animeSession);
      if (page) {
        this.report(describe(page.data));
        this.remember(page.data);
        this.total = page.total;
      }
    }
    // The site's response couldn't be read, or covers only part of the show
    // and the total is still needed.
    if (!this.knows(cards) || this.audio.size < this.total) {
      this.report(this.total ? `all ${this.total} episodes` : 'all episodes');
      const releases = await fetchAllReleases(this.animeSession);
      this.remember(releases);
      this.total = releases.length;
    }
  }

  private mark(cards: Card[]): void {
    for (const {snapshot, episode} of cards) {
      snapshot.append(episodeBadge(!!this.audio.get(episode)));
    }
    this.addSummary();
    const dubs = this.countDubs();
    showPill({
      icon: dubs ? 'check' : 'dot',
      text: dubs ? `${dubs} of ${this.total} dubbed` : 'No dub found',
      autohideMs: 4500,
    });
  }

  private countDubs(): number {
    return [...this.audio.values()].filter(Boolean).length;
  }

  private addSummary(): void {
    const count = document.querySelector('.episode-count');
    if (!this.total || !count || count.querySelector('.ape-dub-summary'))
      return;
    count.append(summaryBadge(this.countDubs(), this.total));
  }
}
