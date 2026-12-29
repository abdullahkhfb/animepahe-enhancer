import {describe, expect, it} from 'vitest';
import {
  findRange,
  formatTime,
  segmentPosition,
} from '../../../src/content/player/skip_ranges.js';

describe('skip ranges', () => {
  const ranges = {
    intro: {start: 10, end: 100},
    outro: {start: 1300, end: null},
    recap: null,
  };

  it('finds the range being played', () => {
    expect(findRange(ranges, 10)).toBe('intro');
    expect(findRange(ranges, 100)).toBeUndefined();
    expect(findRange(ranges, 1389)).toBe('outro');
  });

  it('keeps a mark inside the progress bar', () => {
    expect(segmentPosition(ranges.outro, 1320)?.end).toBe(1320);
    expect(segmentPosition(ranges.intro, 5)).toBeUndefined();
    expect(formatTime(464.2)).toBe('7:44');
  });
});
