// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from 'vitest';
import {NavTab} from '../../../src/content/ui/page_takeover.js';

beforeEach(() => {
  document.body.innerHTML = `<nav><ul class="main-nav">
    <li class="nav-item active"><a href="/anime">anime</a></li></ul></nav>`;
});

describe('NavTab', () => {
  it('keeps Browse before Schedule and restores the menu', () => {
    const tab = (name: string, className: string, afterId?: string) =>
      new NavTab({name, className, afterId, isShowing: () => false});
    const schedule = tab('schedule', 'ape-sc-nav', 'ape-br-nav');
    const browse = tab('browse', 'ape-br-nav');
    schedule.add();
    browse.add();
    const labels = () =>
      [...document.querySelectorAll('li')].map(li => li.textContent);

    expect(labels()).toEqual(['anime', 'browse', 'schedule']);

    browse.setActive(true);
    browse.remove();
    schedule.remove();

    expect(labels()).toEqual(['anime']);
    expect(document.querySelector('li')?.className).toBe('nav-item active');
  });
});
