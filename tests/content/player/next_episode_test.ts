// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from 'vitest';
import {setUpNextEpisode} from '../../../src/content/player/next_episode.js';

afterEach(() => vi.restoreAllMocks());

describe('next episode', () => {
  it('tells a new player whether there is one', () => {
    document.body.innerHTML = `
      <iframe src="https://kwik.cx/e/x"></iframe>
      <div class="sequel"><a href="/play/a/2">next</a></div>`;
    const frame = document.querySelector('iframe')!.contentWindow!;
    const post = vi.spyOn(frame, 'postMessage').mockImplementation(() => {});
    const stop = setUpNextEpisode();

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {type: 'AP_IS_READY'},
        source: frame,
      }),
    );
    stop();

    expect(post).toHaveBeenCalledWith(
      {type: 'AP_NEXT_AVAILABLE', hasNext: true},
      '*',
    );
  });
});
