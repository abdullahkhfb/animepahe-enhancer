import {describe, expect, it} from 'vitest';
import {findEpisodeNumber} from '../../../src/shared/titles/episode_number.js';

describe('findEpisodeNumber', () => {
  it('ignores season numbers', () => {
    expect(findEpisodeNumber('Show 2nd Season - 7')).toBe('7');
    expect(findEpisodeNumber('Show Season 2', 'Episode 142')).toBe('142');
  });

  it('takes a last number only from the other texts', () => {
    expect(findEpisodeNumber('Kaiju No 8')).toBeUndefined();
    expect(findEpisodeNumber('animepahe', '12')).toBe('12');
  });
});
