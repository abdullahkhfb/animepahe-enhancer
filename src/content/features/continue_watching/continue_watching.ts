/**
 * @fileoverview Saves how far each episode was watched and resumes from there.
 * The home page section is not ported yet.
 */

import {Lifecycle} from '../../../shared/lifecycle.js';
import {PLAYER_MESSAGES} from '../../../shared/messages.js';
import type {Settings} from '../../../shared/settings/settings.js';
import {
  loadWatchList,
  readValue,
  saveWatchList,
} from '../../../shared/storage/storage.js';
import {STORAGE_KEYS} from '../../../shared/storage/storage_keys.js';
import {readPlayerMessage} from '../../player/player_frames.js';
import type {Feature} from '../feature.js';
import {
  type EpisodeDetails,
  readEpisodeDetails,
  upsertEntry,
} from './watch_progress.js';

const SAVE_INTERVAL_MS = 5000;
/** A jump this large is a seek, and is saved at once. */
const SEEK_JUMP_SECONDS = 10;

interface Progress {
  details: EpisodeDetails;
  time: number;
  duration: number;
}

export class ContinueWatching implements Feature {
  private lifecycle = new Lifecycle();
  private pending?: Progress;
  private lastSave?: {epSession: string; time: number; at: number};
  private saving = Promise.resolve();
  private isTimerSet = false;

  constructor(private readonly settings: Settings) {}

  start(): void {
    this.lifecycle = new Lifecycle();
    this.lifecycle.listen(window, 'message', event => {
      void this.handleMessage(event as MessageEvent);
    });
    this.lifecycle.listen(window, 'pagehide', () => void this.flush());
    this.lifecycle.listen(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.flush();
    });
  }

  async stop(): Promise<void> {
    this.lifecycle.dispose();
    await this.flush();
  }

  private async handleMessage(event: MessageEvent): Promise<void> {
    const message = readPlayerMessage(event);
    const details = message && readEpisodeDetails();
    if (!details) return;
    if (message.type === PLAYER_MESSAGES.requestTime) {
      const saved = (await loadWatchList()).find(
        item =>
          item.animeSession === details.animeSession &&
          item.epSession === details.epSession,
      );
      event.source?.postMessage(
        {type: PLAYER_MESSAGES.restoreTime, time: saved?.time ?? 0},
        {targetOrigin: '*'},
      );
    } else if (message.type === PLAYER_MESSAGES.updateTime) {
      this.record({details, time: message.time, duration: message.duration});
    }
  }

  /** Saves at once for a new episode or a seek, otherwise every few seconds. */
  private record(progress: Progress): void {
    this.pending = progress;
    const last = this.lastSave;
    const now = Date.now();
    const elapsed = now - (last?.at ?? 0);
    const isNewEpisode = last?.epSession !== progress.details.epSession;
    const hasSeeked =
      !!last &&
      Math.abs(progress.time - last.time - elapsed / 1000) > SEEK_JUMP_SECONDS;

    if (isNewEpisode || hasSeeked || elapsed >= SAVE_INTERVAL_MS) {
      void this.flush();
    } else if (!this.isTimerSet) {
      this.isTimerSet = true;
      this.lifecycle.timeout(() => {
        this.isTimerSet = false;
        void this.flush();
      }, SAVE_INTERVAL_MS - elapsed);
    }
  }

  /** Saves run one after another, so none overwrites a newer one. */
  private flush(): Promise<void> {
    const progress = this.pending;
    if (!progress) return this.saving;
    this.pending = undefined;
    const {details, time, duration} = progress;
    this.lastSave = {epSession: details.epSession, time, at: Date.now()};
    this.saving = this.saving
      .then(async () => {
        const snapshots = (await readValue(STORAGE_KEYS.watchSnapshots)) as
          Record<string, string> | undefined;
        const list = upsertEntry(
          await loadWatchList(),
          {...details, time, duration},
          snapshots?.[details.epSession],
          this.settings.cwMaxEntries,
        );
        await saveWatchList(list);
      })
      .catch((error: unknown) =>
        console.warn('[animepahe-enhancer] Progress not saved:', error),
      );
    return this.saving;
  }
}
