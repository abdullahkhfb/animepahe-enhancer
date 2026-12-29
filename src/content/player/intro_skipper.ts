/**
 * @fileoverview Offers to skip, or skips, the intro and outro in the player.
 */

import type {SkipSetup} from '../../shared/messages.js';
import {ProgressHighlights} from './progress_highlights.js';
import {SkipButton} from './skip_button.js';
import {findRange, rangeEnd, type SkippableType} from './skip_ranges.js';

/** A seek landing this close to the last one isn't skipped again. */
const SEEK_TOLERANCE_SECONDS = 1;

export class IntroSkipper {
  private setup?: SkipSetup;
  private current?: SkippableType;
  private lastSeek = -1;
  private pollTimer?: ReturnType<typeof setInterval>;
  private readonly button: SkipButton;
  private readonly highlights = new ProgressHighlights();

  constructor(private readonly video: HTMLVideoElement) {
    this.button = new SkipButton(() => this.skip());
    video.addEventListener('play', () => this.startPolling());
    video.addEventListener('pause', () => this.stopPolling());
    video.addEventListener('ended', () => {
      this.stopPolling();
      this.button.hide();
    });
    video.addEventListener('timeupdate', () => this.check());
    video.addEventListener('seeking', () => {
      this.lastSeek = video.currentTime;
      this.check();
    });
    video.addEventListener('loadedmetadata', () => this.drawHighlights());
    document.addEventListener('mousemove', () => {
      if (this.current && !this.button.isVisible) this.offer();
    });
  }

  configure(setup: SkipSetup): void {
    this.setup = setup;
    this.current = undefined;
    this.stopPolling();
    this.button.hide();
    if (!this.video.paused) this.startPolling();
    this.check();
    this.drawHighlights();
  }

  private drawHighlights(): void {
    const ranges = this.setup?.showHighlights ? this.setup.ranges : null;
    this.highlights.draw(ranges, this.video.duration);
  }

  private startPolling(): void {
    const {ranges, pollMs} = this.setup ?? {};
    if (!ranges?.intro && !ranges?.outro) return;
    this.pollTimer ??= setInterval(() => this.check(), pollMs);
  }

  private stopPolling(): void {
    clearInterval(this.pollTimer);
    this.pollTimer = undefined;
  }

  private check(): void {
    if (!this.setup) return;
    const time = this.video.currentTime;
    const type = findRange(this.setup.ranges, time);
    if (type !== this.current) {
      this.current = type;
      if (type && !this.setup.autoSkip) this.offer();
      else this.button.hide();
    }
    if (!type || !this.setup.autoSkip) return;
    if (
      this.lastSeek >= 0 &&
      Math.abs(time - this.lastSeek) < SEEK_TOLERANCE_SECONDS
    ) {
      return;
    }
    this.skip();
  }

  private offer(): void {
    if (!this.setup || this.setup.autoSkip) return;
    const label = this.current === 'intro' ? 'Skip Intro' : 'Skip Outro';
    this.button.show(label, this.setup.buttonAutoHideMs);
  }

  private skip(): void {
    const range = this.current && this.setup?.ranges[this.current];
    if (range) {
      this.lastSeek = rangeEnd(range);
      this.video.currentTime = this.lastSeek;
    }
    this.button.hide();
  }
}
