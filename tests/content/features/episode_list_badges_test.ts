// @vitest-environment jsdom
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {EpisodeListBadges} from '../../../src/content/features/dub_badges/episode_list_badges.js';
import {readSiteResponse} from '../../../src/shared/site/resource_cache.js';
import {requestThrottler} from '../../../src/shared/request_throttler.js';

vi.mock('../../../src/shared/site/resource_cache.js', () => ({
  readSiteResponse: vi.fn(),
}));

const page = {
  total: 2,
  last_page: 1,
  data: [
    {session: 'e1', audio: 'eng', title: '', episode: 1},
    {session: 'e2', audio: 'jpn', title: '', episode: 2},
  ],
};

function card(episode: string): string {
  return `<div class="episode-wrap"><div class="episode-snapshot">
    <a class="play" href="/play/a/${episode}"></a></div></div>`;
}

beforeEach(() => {
  document.body.innerHTML = `<div class="episode-count">Episodes (2)</div>
    <div class="episode-list">${card('e1')}${card('e2')}</div>`;
});

describe('episode list badges', () => {
  it('use the response the site fetched, and request nothing', async () => {
    vi.mocked(readSiteResponse).mockResolvedValue({data: page, url: ''});
    const request = vi.spyOn(requestThrottler, 'fetchJson');

    const update = new EpisodeListBadges('a', () => false).update();
    expect(document.querySelectorAll('.ape-dub-spin')).toHaveLength(2);
    await update;

    const badges = [...document.querySelectorAll('.ape-dub-badge')];
    expect(badges.map(badge => badge.textContent)).toEqual(['DUB', 'SUB ONLY']);
    expect(document.querySelector('.ape-dub-spin')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
