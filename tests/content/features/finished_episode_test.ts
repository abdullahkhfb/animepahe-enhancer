// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ContinueWatching} from '../../../src/content/features/continue_watching/continue_watching.js';
import {DEFAULT_SETTINGS} from '../../../src/shared/settings/settings.js';
import {installFakeChrome} from '../../shared/storage/fake_chrome.js';

let feature: ContinueWatching;
let data: Map<string, unknown>;

const saved = () => JSON.parse(String(data.get('ape_cw_v1') ?? '[]'));

/** Sends a progress report as the player frame would. */
function report(time: number): void {
  window.dispatchEvent(
    new MessageEvent('message', {
      data: {type: 'AP_CW_UPDATE_TIME', time, duration: 1440},
      source: document.querySelector('iframe')!.contentWindow,
    }),
  );
}

beforeEach(() => {
  data = installFakeChrome();
  history.pushState(null, '', '/play/a/1');
  document.body.innerHTML = '<iframe src="https://kwik.cx/e/x"></iframe>';
  feature = new ContinueWatching(DEFAULT_SETTINGS);
  feature.start();
});

afterEach(async () => {
  await feature.stop();
  vi.unstubAllGlobals();
});

describe('a finished episode', () => {
  it('gives way to the next one', async () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="scrollArea"><a class="active" href="/play/a/1">Episode 25</a>
        <a href="/play/a/2">Episode 26</a></div>`,
    );
    report(600);
    await vi.waitFor(() => expect(saved()).toHaveLength(1));

    report(1438);
    report(1440);
    await vi.waitFor(() => expect(saved()[0].epSession).toBe('2'));
    await feature.stop();

    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({epNumber: '26', time: 0, duration: 0});
  });

  it('is removed after the last episode, and stays removed', async () => {
    report(600);
    await vi.waitFor(() => expect(saved()).toHaveLength(1));

    report(1438);
    await vi.waitFor(() => expect(saved()).toHaveLength(0));
    await feature.stop();

    expect(saved()).toHaveLength(0);
  });
});
