/**
 * @fileoverview Switches the play page to another episode without reloading
 * it, by copying the parts that differ from that episode's page.
 */

import {EPISODE_EVENT} from '../../../shared/messages.js';
import {allowAutoplayIn} from '../../player/player_frames.js';
import {isWatchFrame} from '../../player/watch_mode.js';
import {requestThrottler} from '../../../shared/request_throttler.js';
import {
  type PlayRelease,
  readReleases,
} from '../../../shared/site/play_page.js';

const FRAME_SELECTOR = '.theatre .player iframe';
/** Replaced inside, because the site's handlers are on these elements. */
const CONTENTS = [
  '#resolutionMenu',
  '#pickDownload',
  '#scrollArea',
  '#episodeMenu',
  '.theatre-info',
];

export function allowAutoplay(page: Document): void {
  allowAutoplayIn(page.querySelector(FRAME_SELECTOR));
}

/** The release most like the current one: audio first, then quality. */
export function pickRelease(
  releases: PlayRelease[],
  current: PlayRelease | undefined,
): PlayRelease | undefined {
  if (!current) return releases.find(release => release.isActive);
  const score = (release: PlayRelease) =>
    Number(release.audio === current.audio) * 8 +
    Number(release.resolution === current.resolution) * 4 +
    Number(release.fansub === current.fansub) * 2 +
    Number(release.isAv1 === current.isAv1);
  return [...releases].sort((a, b) => score(b) - score(a))[0];
}

function replaceContents(next: Document, selector: string): void {
  const source = next.querySelector(selector);
  const target = document.querySelector(selector);
  if (source && target) {
    target.replaceChildren(...document.importNode(source, true).childNodes);
  }
}

/** The previous and next arrows, either of which may not exist. */
function replaceArrows(next: Document): void {
  const player = document.querySelector('.theatre .player');
  for (const selector of ['.prequel', '.sequel']) {
    player?.querySelector(selector)?.remove();
    const source = next.querySelector(`.theatre .player ${selector}`);
    if (source) player?.append(document.importNode(source, true));
  }
}

function markRelease(url: string): void {
  const items = document.querySelectorAll<HTMLElement>(
    '#resolutionMenu .dropdown-item',
  );
  for (const item of items) {
    const isChosen = item.dataset['src'] === url;
    item.classList.toggle('active', isChosen);
    const label = document.querySelector('#fansubMenu');
    if (isChosen && label) {
      label.replaceChildren(...item.cloneNode(true).childNodes);
    }
  }
}

/** Throws if the episode can't be shown this way. */
export async function loadEpisode(url: URL): Promise<void> {
  const html = await requestThrottler.fetchText(url.href, {
    priority: true,
    maxRetries: 1,
  });
  const next = new DOMParser().parseFromString(html, 'text/html');
  const current = readReleases(document).find(release => release.isActive);
  const release = pickRelease(readReleases(next), current);
  const frame = document.querySelector<HTMLIFrameElement>(FRAME_SELECTOR);
  if (!release || !frame) throw new Error('No player for the next episode');

  // The address first: everything read from here on is the new episode's.
  // In the viewer, Back should leave it rather than step through episodes.
  if (isWatchFrame()) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  document.title = next.title;
  for (const selector of CONTENTS) replaceContents(next, selector);
  replaceArrows(next);
  markRelease(release.url);
  document.querySelector('.click-to-load')?.remove();
  allowAutoplay(document);
  frame.src = release.url;
  window.dispatchEvent(new Event(EPISODE_EVENT));
}
