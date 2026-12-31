/**
 * @fileoverview Plays an episode full screen from the home page. Browsers only
 * allow full screen straight from a click, so the page can't be left first.
 * The viewer only exists in full screen: otherwise the play page is shown.
 */

import {allowAutoplayIn} from '../../player/player_frames.js';
import {WATCH_FRAME_NAME, WATCH_MESSAGES} from '../../player/watch_mode.js';

/** With no player by now, the play page is opened normally instead. */
const READY_TIMEOUT_MS = 12_000;
const COVER_LIMIT_MS = 15_000;

/** A black screen with the show's name, until the video is playing. */
function createCover(title: string): HTMLDivElement {
  const cover = document.createElement('div');
  cover.className = 'ape-watch-cover';
  cover.setAttribute('role', 'status');
  const spinner = document.createElement('div');
  spinner.className = 'ape-watch-spinner';
  const label = document.createElement('p');
  label.textContent = title;
  cover.append(spinner, label);
  return cover;
}

/** Must be called from a click. Returns a way to close the viewer. */
export function openWatchOverlay(url: string, title: string): () => void {
  const listeners = new AbortController();
  const {signal} = listeners;
  const overlay = document.createElement('div');
  overlay.className = 'ape-watch';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Now playing');

  const frame = document.createElement('iframe');
  frame.className = 'ape-watch-frame';
  frame.name = WATCH_FRAME_NAME;
  frame.title = 'Episode player';
  allowAutoplayIn(frame);
  frame.src = url;
  const cover = createCover(title);
  let coverTimer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    listeners.abort();
    clearTimeout(timer);
    clearTimeout(coverTimer);
    if (document.fullscreenElement === overlay) {
      document.exitFullscreen().catch(() => {});
    }
    overlay.remove();
    document.documentElement.classList.remove('ape-watch-open');
  };
  /** Goes to the play page of whichever episode is now playing. */
  const openPage = () => {
    // Binge Watch may have moved on from the episode that was clicked.
    const current = frame.contentWindow?.location.href;
    const target = current?.includes('/play/') ? current : url;
    close();
    location.assign(target);
  };
  const timer = setTimeout(openPage, READY_TIMEOUT_MS);

  window.addEventListener(
    'message',
    event => {
      if (event.source !== frame.contentWindow) return;
      const type = (event.data as {type?: string} | undefined)?.type;
      if (type === WATCH_MESSAGES.ready) {
        clearTimeout(timer);
        // In case the player never reports, don't hide it for good.
        coverTimer = setTimeout(() => cover.remove(), COVER_LIMIT_MS);
      }
      if (type === WATCH_MESSAGES.started) cover.remove();
      // The player's own full screen button.
      if (type === WATCH_MESSAGES.toggleFullscreen) openPage();
    },
    {signal},
  );
  document.addEventListener(
    'fullscreenchange',
    () => {
      if (document.fullscreenElement !== overlay) openPage();
    },
    {signal},
  );

  overlay.append(frame, cover);
  document.body.append(overlay);
  document.documentElement.classList.add('ape-watch-open');
  overlay.requestFullscreen().catch(openPage);
  return close;
}
