// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from 'vitest';
import {loadEpisode} from '../../../src/content/features/binge_watch/episode_loader.js';
import {requestThrottler} from '../../../src/shared/request_throttler.js';
import {readReleases} from '../../../src/shared/site/play_page.js';

function release(url: string, audio: string, resolution: number): string {
  return `<button class="dropdown-item" data-src="${url}" data-fansub="a"
    data-audio="${audio}" data-resolution="${resolution}">${url}</button>`;
}

function page(episode: number, releases: string): string {
  return `<div class="theatre"><div class="player">
      <div class="embed-responsive"><iframe></iframe></div></div></div>
    <button id="episodeMenu">Episode ${episode}</button>
    <button id="fansubMenu"></button>
    <div id="resolutionMenu">${releases}</div>`;
}

afterEach(() => vi.restoreAllMocks());

describe('loadEpisode', () => {
  it('switches in place, keeping the audio and quality', async () => {
    history.pushState(null, '', '/play/a/1');
    document.body.innerHTML = page(1, release('old', 'eng', 720));
    document.querySelector('.dropdown-item')!.classList.add('active');
    const menu = document.querySelector('#resolutionMenu');
    vi.spyOn(requestThrottler, 'fetchText').mockResolvedValue(
      page(
        2,
        release('jpn720', 'jpn', 720) +
          release('eng1080', 'eng', 1080) +
          release('eng720', 'eng', 720),
      ),
    );

    await loadEpisode(new URL('/play/a/2', location.href));

    expect(location.pathname).toBe('/play/a/2');
    expect(document.querySelector('iframe')!.getAttribute('src')).toBe(
      'eng720',
    );
    expect(document.querySelector('#episodeMenu')!.textContent).toBe(
      'Episode 2',
    );
    // The same element, so the site's click handler still works.
    expect(document.querySelector('#resolutionMenu')).toBe(menu);
    expect(readReleases(document).find(item => item.isActive)?.url).toBe(
      'eng720',
    );
  });

  it('refuses a page without a player, leaving this one alone', async () => {
    history.pushState(null, '', '/play/a/1');
    document.body.innerHTML = page(1, release('old', 'eng', 720));
    vi.spyOn(requestThrottler, 'fetchText').mockResolvedValue('<p>error</p>');

    await expect(
      loadEpisode(new URL('/play/a/2', location.href)),
    ).rejects.toThrow();
    expect(location.pathname).toBe('/play/a/1');
  });
});
