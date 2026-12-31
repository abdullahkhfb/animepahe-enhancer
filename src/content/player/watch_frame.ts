/**
 * @fileoverview The play page's side of the full screen viewer: show only the
 * player, start it, and hand full screen to the page around it.
 */

import {PLAYER_MESSAGES} from '../../shared/messages.js';
import {findClickToLoad} from '../../shared/site/play_page.js';
import {allowAutoplayIn, readPlayerMessage} from './player_frames.js';
import {sendToViewer, WATCH_MESSAGES} from './watch_mode.js';

/**
 * Loads the player as a click on "Click to load" would. The address is set
 * here because the site's own click handler may not be attached yet.
 */
function loadPlayer(frame: HTMLIFrameElement): void {
  allowAutoplayIn(frame);
  const prompt = findClickToLoad(document);
  const url = prompt?.dataset['url'];
  if (!url) return;
  frame.src = url;
  prompt.remove();
}

export function setUpWatchFrame(): void {
  const frame = document.querySelector<HTMLIFrameElement>(
    '.theatre .player iframe',
  );
  if (!frame) return;
  document.documentElement.classList.add('ape-watching');
  window.addEventListener('message', event => {
    const message = readPlayerMessage(event);
    if (message?.type === PLAYER_MESSAGES.toggleFullscreen) {
      sendToViewer(WATCH_MESSAGES.toggleFullscreen);
    } else if (message?.type === PLAYER_MESSAGES.started) {
      sendToViewer(WATCH_MESSAGES.started);
    }
  });
  sendToViewer(WATCH_MESSAGES.ready);
  loadPlayer(frame);
}
