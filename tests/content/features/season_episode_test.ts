import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  resolveFirstEpisodes,
  seasonEpisode,
} from '../../../src/content/features/continue_watching/season_episode.js';
import {requestThrottler} from '../../../src/shared/request_throttler.js';
import {installFakeChrome} from '../../shared/storage/fake_chrome.js';

const entry = {animeSession: 'a', epSession: 'b', epNumber: '26'};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('season episode numbers', () => {
  it('counts from the first episode of the season', () => {
    const at = (epNumber: string, firstEpisode?: number) =>
      seasonEpisode({...entry, epNumber, firstEpisode} as never);

    expect(at('26', 25)).toBe('2');
    expect(at('7', 1)).toBe('7');
    expect(at('26')).toBe('26');
    expect(at('?', 25)).toBe('?');
  });

  it('looks up entries saved by an earlier version', async () => {
    const data = installFakeChrome({ape_cw_v1: JSON.stringify([entry])});
    const fetcher = vi
      .spyOn(requestThrottler, 'fetchJson')
      .mockResolvedValue({data: [{episode: 25}]});

    expect(await resolveFirstEpisodes()).toBe(true);
    expect(await resolveFirstEpisodes()).toBe(false);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(data.get('ape_cw_v1') as string)[0]).toEqual({
      ...entry,
      firstEpisode: 25,
    });
  });
});
