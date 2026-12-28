// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from 'vitest';
import {
  hasEnglishAudio,
  readAdjacentEpisodes,
  readAnimeTitle,
  readEpisodeNumber,
  readReleases,
} from '../../../src/shared/site/play_page.js';

const PAGE = `
  <div class="sequel hidden-sm-down"><a href="/play/a/143">next</a></div>
  <button id="episodeMenu">Episode 142</button>
  <div id="scrollArea">
    <a href="/play/a/141">Episode 141</a>
    <a class="active" href="/play/a/142">Episode 142</a>
  </div>
  <div id="resolutionMenu">
    <button class="dropdown-item active" data-src="https://kwik.cx/e/x"
      data-fansub="HnY" data-resolution="1080" data-audio="chi"
      data-av1="0">HnY</button>
  </div>
  <div class="theatre-info">
    <h1><span class="sr-only">Watch</span>
      <a href="/anime/a">Kaiju No. 8</a> - 142
      <span class="sr-only">Online</span></h1>
  </div>`;

beforeEach(() => {
  document.title = 'animepahe';
  document.body.innerHTML = PAGE;
});

describe('play page', () => {
  it('reads the title and episode', () => {
    expect(readAnimeTitle(document)).toBe('Kaiju No. 8');
    expect(readEpisodeNumber(document)).toBe('142');
  });

  it('does not count Chinese audio as a dub', () => {
    const releases = readReleases(document);
    expect(releases[0]?.resolution).toBe(1080);
    expect(hasEnglishAudio(releases)).toBe(false);
  });

  it('finds neighbors from the links and the episode list', () => {
    expect(readAdjacentEpisodes(document)).toEqual({
      previous: '/play/a/141',
      next: '/play/a/143',
    });
  });
});
