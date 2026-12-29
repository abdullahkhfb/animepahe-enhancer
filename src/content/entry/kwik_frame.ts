/**
 * @fileoverview Runs inside the Kwik player frame.
 */

import {PLAYER_MESSAGES, type PlayerMessage} from '../../shared/messages.js';
import {resolveSettings} from '../../shared/settings/settings.js';
import {loadSettings} from '../../shared/storage/storage.js';
import {STORAGE_KEYS} from '../../shared/storage/storage_keys.js';
import {IntroSkipper} from '../player/intro_skipper.js';
import {redirectFullscreen} from '../player/page_fullscreen.js';
import {
  reportProgress,
  seekTo,
  sendToPage,
  startPlayback,
} from '../player/resume_playback.js';

/** The page starts listening late, so readiness is announced again. */
const READY_REPEAT_MS = [800, 2500];
const DEFAULT_REPORT_MS = 2000;
/** With no saved time by now, the page isn't going to send one. */
const RESTORE_TIMEOUT_MS = 6000;

async function attach(video: HTMLVideoElement): Promise<void> {
  const settings = await loadSettings().catch(() => undefined);
  const attachedAt = Date.now();
  let isRestored = false;
  // Reporting before the saved time arrives would overwrite it.
  const setReportInterval = reportProgress(
    video,
    settings?.playerUpdateInterval || DEFAULT_REPORT_MS,
    () => isRestored || Date.now() - attachedAt > RESTORE_TIMEOUT_MS,
  );
  const fullscreen = redirectFullscreen(
    () => sendToPage({type: PLAYER_MESSAGES.toggleFullscreen}),
    !!settings?.bingeWatchEnabled,
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[STORAGE_KEYS.settings];
    if (area !== 'local' || !change) return;
    const next = resolveSettings(change.newValue);
    setReportInterval(next.playerUpdateInterval);
    fullscreen.setEnabled(next.bingeWatchEnabled);
  });

  const skipper = new IntroSkipper(video);
  window.addEventListener('message', event => {
    // Only the page holding this frame may control it.
    if (event.source !== window.parent) return;
    const message = event.data as PlayerMessage | undefined;
    if (message?.type === PLAYER_MESSAGES.restoreTime) {
      // Only the first answer seeks: a later one would jump backwards.
      if (!isRestored) seekTo(video, Number(message.time));
      isRestored = true;
    } else if (message?.type === PLAYER_MESSAGES.setRanges) {
      skipper.configure(message);
    } else if (message?.type === PLAYER_MESSAGES.fullscreenDenied) {
      fullscreen.setEnabled(false);
    }
  });

  startPlayback(video);
  const announce = () => {
    if (!isRestored) sendToPage({type: PLAYER_MESSAGES.requestTime});
    sendToPage({type: PLAYER_MESSAGES.playerReady});
  };
  announce();
  READY_REPEAT_MS.forEach(delay => setTimeout(announce, delay));
}

let current: HTMLVideoElement | undefined;

function findVideo(): void {
  const video = document.querySelector('video');
  if (video && video !== current) {
    current = video;
    void attach(video);
  }
}

findVideo();
new MutationObserver(findVideo).observe(document.body, {
  childList: true,
  subtree: true,
});
