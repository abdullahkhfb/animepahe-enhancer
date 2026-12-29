// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {BingeWatch} from '../../../src/content/features/binge_watch/binge_watch.js';
import {DEFAULT_SETTINGS} from '../../../src/shared/settings/settings.js';

let feature: BingeWatch;

/** Sends "the episode ended" as if from the given window. */
function end(source: Window | null): void {
  window.dispatchEvent(
    new MessageEvent('message', {data: {type: 'AP_BW_ENDED'}, source}),
  );
}

const pill = () => document.querySelector('.ape-pill')?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  history.pushState(null, '', '/play/a/1');
  document.body.innerHTML = '<iframe src="https://kwik.cx/e/x"></iframe>';
  feature = new BingeWatch(DEFAULT_SETTINGS);
  feature.start();
});

afterEach(() => {
  feature.stop();
  vi.useRealTimers();
});

describe('BingeWatch', () => {
  it('counts down when the page links to another episode', () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="sequel"><a href="/play/a/2">next</a></div>',
    );

    end(document.querySelector('iframe')!.contentWindow);

    expect(pill()).toContain('Next episode in 5s');
  });

  it('says when it is the last episode', () => {
    end(document.querySelector('iframe')!.contentWindow);

    expect(pill()).toContain('Last episode reached');
  });

  it('ignores messages from anywhere else', () => {
    end(window);

    expect(pill()).toBeUndefined();
  });
});
