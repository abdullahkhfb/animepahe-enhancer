import {describe, expect, it} from 'vitest';
import {
  isSameEpisode,
  removeRepeats,
  upsertEntry,
} from '../../../src/content/features/continue_watching/watch_progress.js';
import type {WatchEntry} from '../../../src/shared/storage/saved_data.js';

function entry(show: string, episode: string, extra = {}): WatchEntry {
  return {
    animeSession: show,
    epSession: episode,
    animeTitle: show,
    epNumber: '1',
    thumbnailUrl: 'poster',
    posterUrl: 'poster',
    playUrl: '',
    time: 1,
    duration: 2,
    ...extra,
  };
}

describe('upsertEntry', () => {
  it('keeps one entry per show, newest first, within the limit', () => {
    const list = [entry('a', '1'), entry('b', '1'), entry('c', '1')];

    const result = upsertEntry(list, entry('b', '2'), undefined, 2);

    expect(result.map(item => item.epSession)).toEqual(['2', '1']);
    expect(result.map(item => item.animeSession)).toEqual(['b', 'a']);
  });

  it('knows a show whose ID the site has changed', () => {
    const old = entry('a', '1', {animeTitle: 'Show Season 2', time: 600});
    const now = entry('b', '9', {animeTitle: 'Show Season 2'});

    expect(isSameEpisode(old, now)).toBe(true);
    expect(upsertEntry([old], now, undefined, 5)).toHaveLength(1);
    expect(removeRepeats([now, old])).toEqual([now]);
  });

  it('keeps the episode image saved earlier', () => {
    const list = [
      entry('a', '1', {thumbnailUrl: 'frame', thumbKind: 'episode'}),
    ];

    const [result] = upsertEntry(list, entry('a', '1'), undefined, 5);

    expect(result).toMatchObject({
      thumbnailUrl: 'frame',
      thumbKind: 'episode',
    });
  });
});
