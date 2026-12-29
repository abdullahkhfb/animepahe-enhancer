// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {SkipWait} from '../../../src/content/features/skip_wait/skip_wait.js';

const sendMessage = vi.fn().mockResolvedValue({ok: true});
let feature: SkipWait;

/** Clicks the download link and reports whether the browser would follow it. */
function click(init: MouseEventInit = {}): boolean {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  return document.querySelector('a')!.dispatchEvent(event);
}

beforeEach(() => {
  sendMessage.mockClear();
  vi.stubGlobal('chrome', {runtime: {sendMessage}});
  history.pushState(null, '', '/play/a/b');
  document.body.innerHTML = '<a href="https://pahe.win/abc">720p</a>';
  feature = new SkipWait();
  feature.start();
});

afterEach(() => feature.stop());

describe('SkipWait', () => {
  it('takes over a plain click on the play page', () => {
    expect(click()).toBe(false);
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'AP_SKIP_WAIT',
      url: 'https://pahe.win/abc',
    });
  });

  it('leaves modified clicks and other pages alone', () => {
    expect(click({ctrlKey: true})).toBe(true);
    history.pushState(null, '', '/');
    expect(click()).toBe(true);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('does nothing after being turned off', () => {
    feature.stop();
    expect(click()).toBe(true);
  });
});
