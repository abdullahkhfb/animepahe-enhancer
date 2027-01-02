// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from 'vitest';
import {countDubs} from '../../../src/content/features/dub_badges/audio_lookup.js';
import {addPlayerBadge} from '../../../src/content/features/dub_badges/player_badge.js';
import {requestThrottler} from '../../../src/shared/request_throttler.js';

afterEach(() => vi.restoreAllMocks());

describe('dub badges', () => {
  it('finds the last dubbed episode without reading every page', async () => {
    // 100 episodes, 30 to a page, the first 65 dubbed.
    const fetcher = vi
      .spyOn(requestThrottler, 'fetchJson')
      .mockImplementation(async url => {
        const page = Number(/page=(\d+)/.exec(url)![1]);
        const count = page === 4 ? 10 : 30;
        const data = Array.from({length: count}, (_, i) => ({
          audio: (page - 1) * 30 + i < 65 ? 'eng' : 'jpn',
        }));
        return {data, total: 100, last_page: 4};
      });

    expect(await countDubs('a')).toEqual({dubs: 65, total: 100});
    expect(fetcher.mock.calls.length).toBeLessThan(4);
  });

  it('badges the play page from its release menu', () => {
    document.body.innerHTML = `
      <div id="resolutionMenu">
        <button class="dropdown-item" data-src="x" data-audio="chi"></button>
      </div>
      <div class="theatre-info"><h1><a href="/anime/a">Show</a></h1></div>`;

    addPlayerBadge();

    expect(document.querySelector('h1 .ape-sub-inline')).not.toBeNull();
  });
});
