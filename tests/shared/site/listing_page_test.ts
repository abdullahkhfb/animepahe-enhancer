// @vitest-environment jsdom
import {describe, expect, it} from 'vitest';
import {
  parseAnimeIndex,
  readEpisodeCards,
  readPagination,
} from '../../../src/shared/site/listing_page.js';

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('lists', () => {
  it('reads the episode of a completed card', () => {
    const page = parse(`
      <div class="episode-list"><div class="episode-wrap" data-id="7">
        <div class="episode-snapshot">
          <img src="a.webp" alt="Snapshot of Episode of X Episode 12">
          <a class="play" href="/play/a/b">Watch</a></div>
        <div class="episode-number text-success"></div>
      </div></div>`);

    expect(readEpisodeCards(page)[0]).toMatchObject({
      episode: '12',
      animeId: 7,
      isCompleted: true,
    });
  });

  it('ignores disabled pagination links', () => {
    const page = parse(`<ul>
      <li class="page-item disabled"><a class="page-link prev-page"></a></li>
      <li class="page-item active"><span class="page-link">1</span></li>
      <li class="page-item"><a class="page-link next-page"></a></li></ul>`);

    expect(readPagination(page)).toEqual({
      currentPage: 1,
      hasPrevious: false,
      hasNext: true,
    });
  });

  it('keys the anime index the way the library is saved', () => {
    const session = '110c37d5-5a02-817b-7362-d1c8ef5bd86c';
    const page = parse(`<div class="row"><div class="col-12">
      <a href="/anime/${session}" title="JoJo\u2019s Show">JoJo</a>
      <span class="badge">BD</span></div></div>`);

    expect(parseAnimeIndex(page).get(session)).toMatchObject({
      nt: "jojo's show",
      disc: 'BD',
    });
  });
});
