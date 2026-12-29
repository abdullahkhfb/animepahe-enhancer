/**
 * @fileoverview Loads the player without a click and plays the next episode
 * when one ends, in place, so full screen is kept.
 */

import {Lifecycle} from '../../../shared/lifecycle.js';
import {PLAYER_MESSAGES} from '../../../shared/messages.js';
import type {Settings} from '../../../shared/settings/settings.js';
import {
  findClickToLoad,
  readAdjacentEpisodes,
} from '../../../shared/site/play_page.js';
import {getPageType} from '../../../shared/site/urls.js';
import {readPlayerMessage, sendToPlayers} from '../../player/player_frames.js';
import {hidePill, showPill} from '../../ui/pill.js';
import type {Feature} from '../feature.js';
import {allowAutoplay, loadEpisode} from './episode_loader.js';

export class BingeWatch implements Feature {
  private lifecycle = new Lifecycle();
  private countdown?: ReturnType<typeof setInterval>;

  constructor(private readonly settings: Settings) {}

  start(): void {
    this.lifecycle = new Lifecycle();
    if (getPageType(location.pathname) !== 'player') return;
    this.lifecycle.listen(window, 'message', event => {
      const message = readPlayerMessage(event);
      if (message?.type === PLAYER_MESSAGES.ended) this.playNext();
      if (message?.type === PLAYER_MESSAGES.toggleFullscreen) {
        void this.toggleFullscreen();
      }
    });
    // The address no longer matches the page after going back.
    this.lifecycle.listen(window, 'popstate', () => location.reload());
    allowAutoplay(document);
    findClickToLoad(document)?.click();
  }

  stop(): void {
    this.lifecycle.dispose();
    if (this.countdown !== undefined) hidePill();
    this.stopCountdown();
  }

  private stopCountdown(): void {
    clearInterval(this.countdown);
    this.countdown = undefined;
  }

  private playNext(): void {
    if (this.countdown !== undefined) return;
    // The page links to the next episode, so nothing has to be requested.
    const {next} = readAdjacentEpisodes(document);
    const url = next ? new URL(next, location.href) : undefined;
    if (!url || getPageType(url.pathname) !== 'player') {
      showPill({icon: 'binge', text: 'Last episode reached', autohideMs: 4000});
      return;
    }
    const total = Math.ceil(this.settings.bingeWatchCountdownMs / 1000);
    if (total <= 0) {
      void this.open(url);
      return;
    }

    let secondsLeft = total;
    const render = () =>
      showPill({
        countdown: {secondsLeft, total},
        text: `Next episode in ${secondsLeft}s`,
        action: {label: 'Cancel', onClick: () => this.cancel()},
      });
    render();
    this.countdown = setInterval(() => {
      if (--secondsLeft > 0) {
        render();
        return;
      }
      this.stopCountdown();
      void this.open(url);
    }, 1000);
    this.lifecycle.onDispose(() => this.stopCountdown());
  }

  private async open(url: URL): Promise<void> {
    showPill({icon: 'spinner', text: 'Loading next episode'});
    try {
      await loadEpisode(url);
      hidePill();
    } catch (error) {
      // A normal page load still gets there, but leaves full screen.
      console.warn('[animepahe-enhancer] Binge Watch:', error);
      location.assign(url);
    }
  }

  private async toggleFullscreen(): Promise<void> {
    const player = document.querySelector('.theatre .player');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await player?.requestFullscreen();
    } catch (error) {
      // The player's own button takes over again from the next press.
      console.warn('[animepahe-enhancer] Full screen refused:', error);
      sendToPlayers({type: PLAYER_MESSAGES.fullscreenDenied});
      showPill({
        icon: 'dot',
        text: 'Press full screen again',
        autohideMs: 3000,
      });
    }
  }

  private cancel(): void {
    this.stopCountdown();
    showPill({icon: 'close', text: 'Binge Watch cancelled', autohideMs: 2500});
  }
}
