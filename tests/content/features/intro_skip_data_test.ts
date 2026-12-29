import {describe, expect, it} from 'vitest';
import {pickMatch} from '../../../src/content/features/intro_skip/anime_id_resolver.js';
import {findRanges} from '../../../src/content/features/intro_skip/timestamps_db.js';

describe('intro skip data', () => {
  const lengths = {intro: 90, outro: 90};

  it('reads an episode and fills in a missing end', () => {
    const episodes = [{episode_number: 2, opening: {start: 5, end: -1}}];

    expect(findRanges(episodes, '2', lengths)?.intro).toEqual({
      start: 5,
      end: 95,
    });
    expect(findRanges(episodes, '3', lengths)).toBeUndefined();
  });

  it('counts a later season from 1, as the timestamps do', () => {
    const season = [1, 2].map(number => ({
      episode_number: number,
      opening: {start: number, end: 90},
    }));

    expect(findRanges(season, '25', lengths, [25, 26])?.intro?.start).toBe(1);
    expect(findRanges(season, '2', lengths, [1, 2])?.intro?.start).toBe(2);
  });

  it('keeps the number when the timestamps cover both seasons', () => {
    const whole = [1, 13, 24].map(number => ({
      episode_number: number,
      opening: {start: number, end: 90},
    }));

    expect(findRanges(whole, '13', lengths, [13, 14])?.intro?.start).toBe(13);
  });

  it('rejects a poor title match', () => {
    const results = [{id: 1, title: {romaji: 'Monster'}}];

    expect(pickMatch('Monster', results)?.id).toBe(1);
    expect(pickMatch('Frieren', results)).toBeUndefined();
  });
});
