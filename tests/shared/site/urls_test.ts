import {describe, expect, it} from 'vitest';
import {
  extractAnimeSession,
  getPageType,
  parseSessions,
  releaseApiPath,
  searchApiPath,
} from '../../../src/shared/site/urls.js';

describe('urls', () => {
  it('classify paths', () => {
    expect(getPageType('/')).toBe('home');
    expect(getPageType('/anime')).toBe('other');
    expect(getPageType('/anime/abc')).toBe('episodeList');
    expect(getPageType('/play/abc/def')).toBe('player');
    expect(parseSessions('/play/abc/def')).toEqual({
      animeSession: 'abc',
      epSession: 'def',
    });
  });

  it('tell sessions from filter pages', () => {
    const session = '110c37d5-5a02-817b-7362-d1c8ef5bd86c';
    expect(extractAnimeSession(`/anime/${session}?x=1`)).toBe(session);
    expect(extractAnimeSession('/anime/completed')).toBe('');
  });

  it('build the requests the site makes', () => {
    expect(releaseApiPath('abc', 2)).toBe(
      '/api?m=release&id=abc&sort=episode_asc&page=2',
    );
    expect(searchApiPath('re zero')).toBe('/api?m=search&q=re%20zero');
  });
});
