/**
 * @fileoverview Looks up the current episode's intro and outro and sends them
 * to the player.
 */

import {Lifecycle} from '../../../shared/lifecycle.js';
import {
  EPISODE_EVENT,
  PLAYER_MESSAGES,
  type SkipRanges,
  type SkipSetup,
} from '../../../shared/messages.js';
import type {Settings} from '../../../shared/settings/settings.js';
import {
  readAnimeTitle,
  readEpisodeNumber,
  readListedEpisodes,
} from '../../../shared/site/play_page.js';
import {parseSessions} from '../../../shared/site/urls.js';
import {readPlayerMessage, sendToPlayers} from '../../player/player_frames.js';
import {hidePill, type PillMessage, showPill} from '../../ui/pill.js';
import type {Feature} from '../feature.js';
import {resolveAnidbId} from './anime_id_resolver.js';
import {findRanges, loadDatabase} from './timestamps_db.js';

const NO_RANGES: SkipRanges = {intro: null, outro: null, recap: null};

export class IntroSkip implements Feature {
  private lifecycle = new Lifecycle();
  private setup?: SkipSetup;
  private isBusy = false;
  /** Counts episodes, so a late lookup can't apply to the next one. */
  private generation = 0;

  constructor(private readonly settings: Settings) {}

  start(): void {
    this.lifecycle = new Lifecycle();
    this.lifecycle.listen(window, 'message', event => {
      const message = readPlayerMessage(event);
      // A new player, after changing release, needs the ranges again.
      if (message?.type === PLAYER_MESSAGES.playerReady && this.setup) {
        sendToPlayers(this.setup);
      }
    });
    this.lifecycle.listen(window, EPISODE_EVENT, () => {
      this.setup = undefined;
      this.generation++;
      void this.lookUp();
    });
    // Not awaited: other features shouldn't wait for the download.
    void this.lookUp();
  }

  stop(): void {
    this.lifecycle.dispose();
    this.send(NO_RANGES);
    if (this.isBusy) hidePill();
  }

  private send(ranges: SkipRanges): void {
    this.setup = {
      type: PLAYER_MESSAGES.setRanges,
      ranges,
      autoSkip: this.settings.introSkipAutoSkip,
      pollMs: this.settings.introSkipPollMs,
      buttonAutoHideMs: this.settings.introSkipButtonAutoHideMs,
      showHighlights: this.settings.introSkipShowHighlights,
    };
    sendToPlayers(this.setup);
  }

  private show(message: PillMessage): void {
    if (!this.lifecycle.disposed) showPill(message);
  }

  private showMissing(detail: string): void {
    this.show({icon: 'dot', text: 'No skip data', detail, autohideMs: 4000});
  }

  private async lookUp(): Promise<void> {
    const sessions = parseSessions(location.pathname);
    const title = readAnimeTitle(document);
    const episode = readEpisodeNumber(document);
    if (!sessions?.epSession || !title || !episode) return;

    this.isBusy = true;
    const generation = this.generation;
    try {
      this.show({icon: 'spinner', text: 'Resolving anime'});
      const anidbId = await resolveAnidbId(
        sessions.animeSession,
        title,
        this.settings.introSkipIdCacheHours * 60 * 60 * 1000,
      );
      if (!anidbId) return this.showMissing('not in database');

      this.show({icon: 'spinner', text: 'Looking up timestamps'});
      const database = await loadDatabase(
        this.settings.introSkipDbRefreshHours,
        () => this.show({icon: 'spinner', text: 'Downloading skip database'}),
      );
      if (this.lifecycle.disposed || generation !== this.generation) return;
      const ranges = findRanges(
        database[anidbId],
        episode,
        {
          intro: this.settings.introSkipDefaultOpDuration,
          outro: this.settings.introSkipDefaultEdDuration,
        },
        readListedEpisodes(document),
      );
      if (!ranges) return this.showMissing('none for this episode');

      const {intro, outro} = ranges;
      this.send(ranges);
      this.show({
        icon: 'skip',
        text: 'Skip data ready',
        detail: intro && outro ? 'Intro and outro' : intro ? 'Intro' : 'Outro',
        autohideMs: 3500,
      });
    } catch (error) {
      console.warn('[animepahe-enhancer] Intro Skip:', error);
      this.show({
        icon: 'dot',
        text: 'Skip data unavailable',
        autohideMs: 5000,
      });
    } finally {
      this.isBusy = false;
    }
  }
}
