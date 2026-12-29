/**
 * @fileoverview Marks the intro, outro and recap on the progress bar.
 */

import type {SkipRanges} from '../../shared/messages.js';
import {formatTime, segmentPosition} from './skip_ranges.js';

const BAR_SELECTOR = '.plyr__progress';
const LABELS = {recap: 'Recap', intro: 'Intro', outro: 'Outro'} as const;

interface Segment {
  left: number;
  width: number;
  text: string;
}

function createMark(className: string): HTMLDivElement {
  const mark = document.createElement('div');
  mark.className = className;
  return mark;
}

export class ProgressHighlights {
  private bar?: HTMLElement;
  private tip?: HTMLDivElement;
  private segments: Segment[] = [];
  private readonly boundBars = new WeakSet<HTMLElement>();

  /** Redraws the marks. Null ranges remove them. */
  draw(ranges: SkipRanges | null, duration: number): void {
    const bar = document.querySelector<HTMLElement>(BAR_SELECTOR) ?? undefined;
    if (!bar) return;
    this.bar = bar;
    bar
      .querySelectorAll('.ape-skip-range, .ape-skip-tip')
      .forEach(mark => mark.remove());
    this.segments = [];
    bar.classList.toggle('ape-skip-bar', !!ranges);
    if (!ranges || !(duration > 0)) return;

    for (const type of ['recap', 'intro', 'outro'] as const) {
      const range = ranges[type];
      const position = range && segmentPosition(range, duration);
      if (!position) continue;
      const {left, width, start, end} = position;
      const mark = createMark(`ape-skip-range ape-skip-range-${type}`);
      mark.style.left = `${left}%`;
      mark.style.width = `${width}%`;
      bar.append(mark);
      const text = `${LABELS[type]} ${formatTime(start)} to ${formatTime(end)}`;
      this.segments.push({left, width, text});
    }
    this.tip = createMark('ape-skip-tip');
    bar.append(this.tip);
    this.bindTip(bar);
  }

  private bindTip(bar: HTMLElement): void {
    if (this.boundBars.has(bar)) return;
    this.boundBars.add(bar);
    bar.addEventListener('mousemove', event => {
      const box = bar.getBoundingClientRect();
      const percent = ((event.clientX - box.left) / box.width) * 100;
      this.showTip(
        this.segments.find(
          ({left, width}) => percent >= left && percent <= left + width,
        ),
      );
    });
    bar.addEventListener('mouseleave', () => this.showTip(undefined));
  }

  private showTip(segment: Segment | undefined): void {
    if (!this.tip) return;
    if (segment) {
      this.tip.textContent = segment.text;
      this.tip.style.left = `${segment.left}%`;
    }
    this.tip.classList.toggle('is-visible', !!segment);
  }
}
