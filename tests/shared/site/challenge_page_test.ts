// @vitest-environment jsdom
import {describe, expect, it} from 'vitest';
import {isChallengePage} from '../../../src/shared/site/challenge_page.js';

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('isChallengePage', () => {
  it('recognizes the check in any language', () => {
    const page = parse('<title>Un instant…</title><div class="ray-id"></div>');
    expect(isChallengePage(page)).toBe(true);
  });

  it('leaves a normal page alone', () => {
    const page = parse(
      '<title>animepahe</title>' +
        '<script src="/cdn-cgi/challenge-platform/scripts/a.js"></script>',
    );
    expect(isChallengePage(page)).toBe(false);
  });
});
