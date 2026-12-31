/**
 * @fileoverview One Continue Watching card.
 */

import type {WatchEntry} from '../../../shared/storage/saved_data.js';
import {ICONS} from '../../ui/icons.js';
import {seasonEpisode} from './season_episode.js';

/** What a card can ask for. */
export interface CardActions {
  play(entry: WatchEntry, url: string): void;
  remove(entry: WatchEntry, card: HTMLElement): void;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function timeLeftLabel({time, duration}: WatchEntry): string {
  // Only an episode offered after the previous one has no length yet.
  if (!(duration > 0)) return 'Next episode';
  const seconds = Math.max(0, duration - (time || 0));
  return seconds < 60 ? 'Almost done' : `${Math.ceil(seconds / 60)} min left`;
}

/** The saved play address, on the domain being browsed. */
export function playUrl(entry: WatchEntry): string {
  const {pathname} = new URL(entry.playUrl, location.origin);
  return new URL(pathname, location.origin).href;
}

export function cardKey(entry: WatchEntry): string {
  return `${entry.animeSession}/${entry.epSession}`;
}

export function createCard(
  entry: WatchEntry,
  isClassic: boolean,
  actions: CardActions,
): HTMLDivElement {
  const card = createElement('div', 'ape-cw-card');
  card.dataset['apeCw'] = cardKey(entry);
  const url = playUrl(entry);
  const number = seasonEpisode(entry);
  const timeLeft = timeLeftLabel(entry);

  const link = createElement('a', 'ape-cw-link');
  link.href = url;
  link.title = `${entry.animeTitle}, episode ${number}`;
  link.setAttribute(
    'aria-label',
    timeLeft ? `${link.title}, ${timeLeft}` : link.title,
  );
  link.addEventListener('click', event => {
    const {button, ctrlKey, metaKey, shiftKey, altKey} = event;
    if (button !== 0 || ctrlKey || metaKey || shiftKey || altKey) return;
    event.preventDefault();
    actions.play(entry, url);
  });

  const wrap = createElement('div', 'ape-cw-thumb-wrap');
  const image = createElement('img', 'ape-cw-thumb');
  image.src = isClassic
    ? entry.posterUrl || entry.thumbnailUrl
    : entry.thumbnailUrl;
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => (image.hidden = true));

  const play = createElement('span', 'ape-cw-play');
  play.append(ICONS.play());
  const overlay = createElement('div', 'ape-cw-overlay');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.append(play);
  wrap.append(image, createElement('div', 'ape-cw-grad'), overlay);
  if (timeLeft) {
    wrap.append(createElement('span', 'ape-cw-left', timeLeft));
  }
  const episode = createElement('span', 'ape-cw-ep');
  episode.append(createElement('small', '', 'EP'), number);
  wrap.append(createElement('span', 'ape-cw-title', entry.animeTitle), episode);
  if (entry.duration > 0) {
    const percent = Math.max(0, (entry.time / entry.duration) * 100);
    const bar = createElement('div', 'ape-cw-prog-bar');
    bar.style.width = `${Math.min(100, percent).toFixed(1)}%`;
    const track = createElement('div', 'ape-cw-prog-bg');
    track.append(bar);
    wrap.append(track);
  }
  link.append(wrap, createElement('span', 'ape-cw-caption', entry.animeTitle));

  const remove = createElement('button', 'ape-cw-remove-btn');
  remove.type = 'button';
  remove.title = 'Remove from Continue Watching';
  remove.setAttribute('aria-label', `Remove ${entry.animeTitle}`);
  remove.append(ICONS.close());
  remove.addEventListener('click', () => actions.remove(entry, card));

  card.append(link, remove);
  return card;
}
