/**
 * @fileoverview Data written by the released extension must still read
 * correctly. The samples follow its formats exactly.
 */

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {installFakeChrome} from './fake_chrome.js';
import {parseNotifyState} from '../../../src/shared/storage/saved_data.js';

const WATCH_ENTRY = {
  animeSession: '110c37d5-5a02-817b-7362-d1c8ef5bd86c',
  epSession: '37d0c1fe',
  animeTitle: 'Huo Wang',
  epNumber: '5',
  thumbnailUrl: 'https://i.animepahe.pw/a.jpg',
  posterUrl: 'https://i.animepahe.pw/a.jpg',
  playUrl: 'https://animepahe.pw/play/a/b',
  time: 464.18,
  duration: 1465,
  thumbKind: 'episode',
};

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('saved data from the released extension', () => {
  it('reads and rewrites the watch list unchanged', async () => {
    const raw = JSON.stringify([WATCH_ENTRY]);
    const data = installFakeChrome({ape_cw_v1: raw});
    const storage = await import('../../../src/shared/storage/storage.js');

    const list = await storage.loadWatchList();
    await storage.saveWatchList(list);

    expect(list).toEqual([WATCH_ENTRY]);
    expect(data.get('ape_cw_v1')).toBe(raw);
  });

  it('keeps user choices and drops removed settings', async () => {
    installFakeChrome({
      ape_settings: {
        cwEnabled: false,
        cwMaxEntries: 60,
        dubHomePickerEnabled: true,
      },
    });
    const storage = await import('../../../src/shared/storage/storage.js');

    const settings = await storage.loadSettings();

    expect(settings.cwEnabled).toBe(false);
    expect(settings.cwMaxEntries).toBe(60);
    expect(settings.browseEnabled).toBe(true);
    expect(settings).not.toHaveProperty('dubHomePickerEnabled');
  });

  it('reads followed shows and their notices', () => {
    const state = {
      v: 1,
      follow: {
        'huo wang': {session: 'a', title: 'Huo Wang', lastAt: 1, lastEp: 5},
      },
      feed: [
        {
          nt: 'huo wang',
          title: 'Huo Wang',
          session: 'a',
          epSession: 'b',
          episode: 5,
          at: 1,
          read: false,
        },
      ],
      checkedAt: 2,
    };

    expect(parseNotifyState(state)).toEqual(state);
  });

  it('survives damaged data', async () => {
    installFakeChrome({ape_cw_v1: '{not json'});
    const storage = await import('../../../src/shared/storage/storage.js');

    expect(await storage.loadWatchList()).toEqual([]);
    expect(parseNotifyState('nonsense').feed).toEqual([]);
  });
});

describe('cache entries', () => {
  it('reads fresh entries and removes expired and legacy ones', async () => {
    const data = installFakeChrome({
      d2_fresh: `${Date.now()}|v1|{"dub":true}`,
      d2_old: '1000|v1|{"dub":true}',
      h2_legacy: '1000|v1|{}',
      ape_cw_v1: '[]',
    });
    const cache = await import('../../../src/shared/storage/expiring_cache.js');

    expect(await cache.readCache('d2_fresh')).toEqual({dub: true});
    await cache.collectExpired();

    expect([...data.keys()].sort()).toEqual(['ape_cw_v1', 'd2_fresh']);
  });
});
