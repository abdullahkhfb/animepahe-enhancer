/**
 * @fileoverview Calculations on intro, outro and recap ranges.
 */

import type {SkipRanges, TimeRange} from '../../shared/messages.js';

const DEFAULT_LENGTH_SECONDS = 90;

export type SkippableType = 'intro' | 'outro';

/** Where a range ends, assuming a usual length if the end is unknown. */
export function rangeEnd(range: TimeRange): number {
  return range.end !== null && range.end >= 0
    ? range.end
    : range.start + DEFAULT_LENGTH_SECONDS;
}

/** Which skippable range `time` falls in. */
export function findRange(
  ranges: SkipRanges,
  time: number,
): SkippableType | undefined {
  return (['intro', 'outro'] as const).find(type => {
    const range = ranges[type];
    return range && time >= range.start && time < rangeEnd(range);
  });
}

/** Where to draw a range on the progress bar, as percentages. */
export function segmentPosition(
  range: TimeRange,
  duration: number,
): {left: number; width: number; start: number; end: number} | undefined {
  const start = Math.max(0, Math.min(range.start, duration));
  const end = Math.max(start, Math.min(rangeEnd(range), duration));
  if (end <= start) return undefined;
  return {
    start,
    end,
    left: (start / duration) * 100,
    width: ((end - start) / duration) * 100,
  };
}

/** Formats seconds as `m:ss`. */
export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${minutes}:${rest}`;
}
