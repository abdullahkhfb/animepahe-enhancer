import {describe, expect, it} from 'vitest';
import {
  findKwikUrl,
  isPaheLink,
} from '../../src/background/pahewin_resolver.js';

describe('pahe.win links', () => {
  it('accepts only pahe.win', () => {
    expect(isPaheLink('https://pahe.win/kNiFc')).toBe(true);
    expect(isPaheLink('https://pahe.win.example.com/a')).toBe(false);
    expect(isPaheLink('http://pahe.win/a')).toBe(false);
    expect(isPaheLink('https://pahe.win/a?next=x')).toBe(false);
  });

  it('finds the Kwik address, also with escaped slashes', () => {
    const expected = 'https://kwik.cx/f/Ysl4p8';
    expect(findKwikUrl('href="https://kwik.cx/f/Ysl4p8"')).toBe(expected);
    expect(findKwikUrl('"https:\\/\\/KWIK.cx\\/e\\/Ysl4p8"')).toBe(expected);
    expect(findKwikUrl('nothing here')).toBeUndefined();
  });
});
