import {describe, expect, it} from 'vitest';
import {
  editDistance,
  toLibraryKey,
  toSearchKey,
  toTimestampKey,
} from '../../../src/shared/titles/title_matching.js';

describe('title keys', () => {
  it('treat punctuation differently', () => {
    const title = ' Re:Zero \u2019 Season  2 ';
    expect(toSearchKey(title)).toBe('rezero season 2');
    expect(toTimestampKey(title)).toBe('re zero season 2');
    expect(toLibraryKey(title)).toBe("re:zero ' season 2");
  });

  it('measure edit distance', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
  });
});
