// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  playUrl,
  timeLeftLabel,
} from '../../../src/content/features/continue_watching/continue_card.js';
import {
  createSection,
  refreshSection,
} from '../../../src/content/features/continue_watching/continue_section.js';
import type {WatchEntry} from '../../../src/shared/storage/saved_data.js';

function entry(show: string): WatchEntry {
  return {
    animeSession: show,
    epSession: '1',
    animeTitle: show,
    epNumber: '1',
    thumbnailUrl: '',
    posterUrl: '',
    playUrl: `https://animepahe.com/play/${show}/1`,
    time: 600,
    duration: 1440,
  };
}

const actions = {play: vi.fn(), remove: vi.fn(), clear: vi.fn()};
const options = {isClassic: false, cardsPerPage: 2};

afterEach(() => vi.clearAllMocks());

describe('Continue Watching section', () => {
  it('counts the cards and folds the extra ones', () => {
    const section = createSection(['a', 'b', 'c'].map(entry), options, actions);

    expect(section.querySelector('.ape-cw-count')!.textContent).toBe('3');
    expect(section.querySelectorAll('.ape-cw-extra')).toHaveLength(1);

    section.querySelector('.ape-cw-card')!.remove();
    refreshSection(section, 2);

    expect(section.querySelectorAll('.ape-cw-extra')).toHaveLength(0);
  });

  it('plays on a plain click and leaves Ctrl+click alone', () => {
    const section = createSection([entry('a')], options, actions);
    const link = section.querySelector('a')!;
    const click = (init: MouseEventInit) =>
      link.dispatchEvent(
        new MouseEvent('click', {cancelable: true, bubbles: true, ...init}),
      );

    expect(click({ctrlKey: true})).toBe(true);
    expect(click({})).toBe(false);
    expect(actions.play).toHaveBeenCalledTimes(1);
  });

  it('plays on the domain being browsed', () => {
    expect(playUrl(entry('a'))).toBe(`${location.origin}/play/a/1`);
    expect(timeLeftLabel(entry('a'))).toBe('14 min left');
  });
});
