/**
 * @fileoverview Shows which episodes and shows have an English dub.
 */

import {Lifecycle} from '../../../shared/lifecycle.js';
import {EPISODE_EVENT} from '../../../shared/messages.js';
import type {Settings} from '../../../shared/settings/settings.js';
import {getPageType, parseSessions} from '../../../shared/site/urls.js';
import {collectExpired} from '../../../shared/storage/expiring_cache.js';
import {isWatchFrame} from '../../player/watch_mode.js';
import {hidePill, showPill} from '../../ui/pill.js';
import type {Feature} from '../feature.js';
import {BADGE_SELECTOR} from './badge_element.js';
import {EpisodeListBadges} from './episode_list_badges.js';
import {releaseCards, scanHomeCards} from './home_scan.js';
import {addPlayerBadge} from './player_badge.js';

const REDRAW_DELAY_MS = 150;
/** How long to leave a rate limited list before trying again. */
const RETRY_MS = 90_000;

export class DubBadges implements Feature {
  private lifecycle = new Lifecycle();

  constructor(private readonly settings: Settings) {}

  start(): void {
    this.lifecycle = new Lifecycle();
    // The viewer shows only the player.
    if (isWatchFrame()) return;
    const ttlMs = this.settings.cacheTtlHours * 60 * 60 * 1000;
    void collectExpired(ttlMs);
    const page = getPageType(location.pathname);
    if (page === 'player') {
      addPlayerBadge();
      this.lifecycle.listen(window, EPISODE_EVENT, addPlayerBadge);
    } else if (page === 'episodeList') {
      this.startEpisodeList();
    } else if (page === 'home' && this.settings.dubHomeScanEnabled) {
      const scan = () =>
        void scanHomeCards({
          batchSize: Math.max(1, this.settings.dubHomeBatchSize),
          ttlMs,
          isStopped: () => this.lifecycle.disposed,
        });
      scan();
      this.watchPage(scan);
    }
  }

  stop(): void {
    this.lifecycle.dispose();
    releaseCards();
    document.querySelectorAll(BADGE_SELECTOR).forEach(badge => badge.remove());
    hidePill();
  }

  private startEpisodeList(): void {
    const session = parseSessions(location.pathname)?.animeSession;
    if (!session) return;
    const badges = new EpisodeListBadges(
      session,
      () => this.lifecycle.disposed,
    );
    let isPaused = false;
    const update = () => {
      if (isPaused) return;
      badges.update().catch((error: unknown) => {
        console.warn('[animepahe-enhancer] Dub scan:', error);
        showPill({icon: 'dot', text: 'Dub scan paused', autohideMs: 5000});
        isPaused = true;
        this.lifecycle.timeout(() => {
          isPaused = false;
          update();
        }, RETRY_MS);
      });
    };
    update();
    this.watchPage(update);
  }

  /** The site redraws its cards when the page or sort order changes. */
  private watchPage(redraw: () => void): void {
    let isWaiting = false;
    const options = {childList: true, subtree: true};
    this.lifecycle.observe(document.body, options, () => {
      if (isWaiting) return;
      isWaiting = true;
      this.lifecycle.timeout(() => {
        isWaiting = false;
        redraw();
      }, REDRAW_DELAY_MS);
    });
  }
}
