/**
 * @fileoverview Saves how far each episode was watched, resumes from there, and
 * lists the episodes on the home page.
 */

import {Lifecycle} from '../../../shared/lifecycle.js';
import {PLAYER_MESSAGES} from '../../../shared/messages.js';
import type {Settings} from '../../../shared/settings/settings.js';
import {getPageType} from '../../../shared/site/urls.js';
import type {WatchEntry} from '../../../shared/storage/saved_data.js';
import {
  loadWatchList,
  removeValues,
  saveWatchList,
} from '../../../shared/storage/storage.js';
import {STORAGE_KEYS} from '../../../shared/storage/storage_keys.js';
import {readPlayerMessage} from '../../player/player_frames.js';
import {isWatchFrame} from '../../player/watch_mode.js';
import type {Feature} from '../feature.js';
import {
  createSection,
  refreshSection,
  SECTION_CLASS,
} from './continue_section.js';
import {resolveFirstEpisodes} from './season_episode.js';
import {
  collectSnapshots,
  readSnapshots,
  resolveThumbnails,
} from './thumbnails.js';
import {
  type EpisodeDetails,
  isFinished,
  isSameEpisode,
  isSameShow,
  removeRepeats,
  readEpisodeDetails,
  readNextEpisode,
  upsertEntry,
} from './watch_progress.js';
import {openWatchOverlay} from './watch_overlay.js';

const SAVE_INTERVAL_MS = 5000;
/** A jump this large is a seek, and is saved at once. */
const SEEK_JUMP_SECONDS = 10;
const COLLECT_DELAY_MS = 400;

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
  private isCollecting = false;
  private closeViewer?: () => void;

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
    if (isWatchFrame()) return;
    this.startCollecting();
    if (getPageType(location.pathname) === 'home') void this.showSection();
  }

  async stop(): Promise<void> {
    this.closeViewer?.();
    this.lifecycle.dispose();
    document.querySelector(`.${SECTION_CLASS}`)?.remove();
    await this.flush();
  }

  /** The site draws episode cards late, and again on each page. */
  private startCollecting(): void {
    const schedule = () => {
      if (this.isCollecting) return;
      this.isCollecting = true;
      this.lifecycle.timeout(() => {
        this.isCollecting = false;
        collectSnapshots(document).catch(() => {});
      }, COLLECT_DELAY_MS);
    };
    schedule();
    const options = {childList: true, subtree: true};
    this.lifecycle.observe(document.body, options, schedule);
  }

  /** Draws the section, or redraws it after something changed. */
  private async showSection(): Promise<void> {
    const saved = await loadWatchList();
    // Entries finished before they were removed automatically.
    // And repeats saved under an older ID of the same show.
    const list = removeRepeats(saved.filter(entry => !isFinished(entry)));
    if (list.length < saved.length) await saveWatchList(list);
    const latest = document.querySelector('.latest-release');
    if (this.lifecycle.disposed || !latest) return;
    document.querySelector(`.${SECTION_CLASS}`)?.remove();
    if (!list.length) return;

    const {cwCardsPerPage, cwClassicLayout} = this.settings;
    const section = createSection(
      list,
      {isClassic: cwClassicLayout, cardsPerPage: cwCardsPerPage},
      {
        play: (entry, url) => this.play(url, entry.animeTitle),
        remove: (entry, card) => void this.remove(entry, card),
        clear: () => void removeValues(STORAGE_KEYS.watchList),
      },
    );
    latest.before(section);
    const hasNewNumbers = await resolveFirstEpisodes();
    const hasNewImages = await resolveThumbnails();
    if ((hasNewNumbers || hasNewImages) && !this.lifecycle.disposed) {
      await this.showSection();
    }
  }

  private play(url: string, title: string): void {
    this.closeViewer = openWatchOverlay(url, title);
  }

  private async remove(entry: WatchEntry, card: HTMLElement): Promise<void> {
    const list = await loadWatchList();
    await saveWatchList(list.filter(item => !isSameShow(item, entry)));
    const section = card.closest(`.${SECTION_CLASS}`);
    card.remove();
    if (section) refreshSection(section, this.settings.cwCardsPerPage);
  }

  private async handleMessage(event: MessageEvent): Promise<void> {
    const message = readPlayerMessage(event);
    const details = message && readEpisodeDetails();
    if (!details) return;
    if (message.type === PLAYER_MESSAGES.requestTime) {
      const saved = (await loadWatchList()).find(item =>
        isSameEpisode(item, details),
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
    if (isFinished(progress)) {
      this.forget(progress.details);
      return;
    }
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

  /**
   * Swaps a finished episode for the next one, or drops it after the last,
   * once any save already under way is done.
   */
  private forget(details: EpisodeDetails): void {
    // Read now: Binge Watch may be about to change the page.
    const next = readNextEpisode(details);
    this.pending = undefined;
    // So that watching it again is saved at once.
    this.lastSave = undefined;
    this.saving = this.saving
      .then(async () => {
        const list = await loadWatchList();
        const kept = list.filter(item => !isSameEpisode(item, details));
        // The player reports the end more than once.
        if (kept.length === list.length) return;
        await saveWatchList(next ? [next, ...kept] : kept);
      })
      .catch((error: unknown) =>
        console.warn('[animepahe-enhancer] Entry not removed:', error),
      );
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
        const snapshots = await readSnapshots();
        const list = upsertEntry(
          await loadWatchList(),
          {...details, time, duration},
          snapshots[details.epSession],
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
