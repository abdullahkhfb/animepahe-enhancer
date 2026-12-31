/**
 * @fileoverview Runs inside the Kwik player frame.
 */

import {PLAYER_MESSAGES, type PlayerMessage} from '../../shared/messages.js';
import {resolveSettings} from '../../shared/settings/settings.js';
import {loadSettings} from '../../shared/storage/storage.js';
import {STORAGE_KEYS} from '../../shared/storage/storage_keys.js';
import {IntroSkipper} from '../player/intro_skipper.js';
import {offerNextEpisode} from '../player/next_button.js';
import {redirectFullscreen} from '../player/page_fullscreen.js';
import {
  reportProgress,
  seekTo,
  sendToPage,
  startPlayback,
} from '../player/resume_playback.js';

/** The page starts listening late, so readiness is announced again. */
const READY_REPEAT_MS = [200, 800, 2500];
const DEFAULT_REPORT_MS = 2000;
/** With no saved time by now, the page isn't going to send one. */
const RESTORE_TIMEOUT_MS = 6000;

/** True when the play page holding this frame is itself in a frame. */
function isInViewer(): boolean {
  return window.parent !== window.top;
}

/** A blocked video is shown after this long, so it can be clicked. */
const BLOCKED_AFTER_MS = 4000;

/** Tells the page once there is something to show. */
function reportStart(video: HTMLVideoElement, isSettled: () => boolean): void {
  let isReported = false;
  const report = () => {
    if (isReported) return;
    isReported = true;
    sendToPage({type: PLAYER_MESSAGES.started});
  };
  // Not before the seek to the saved time, or the start would flash by.
  video.addEventListener('timeupdate', () => {
    if (!video.paused && !video.seeking && isSettled()) report();
  });
  const reportIfBlocked = () =>
    setTimeout(() => video.paused && report(), BLOCKED_AFTER_MS);
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) reportIfBlocked();
  else video.addEventListener('loadeddata', reportIfBlocked, {once: true});
}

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
  let isBingeOn = !!settings?.bingeWatchEnabled;
  let hasNext = false;
  // Full screen must belong to the page whenever the episode can be swapped.
  const needsPageFullscreen = () => isInViewer() || isBingeOn || hasNext;
  const fullscreen = redirectFullscreen(
    () => sendToPage({type: PLAYER_MESSAGES.toggleFullscreen}),
    needsPageFullscreen(),
  );
  const nextButton = offerNextEpisode(video, () =>
    sendToPage({type: PLAYER_MESSAGES.playNext}),
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[STORAGE_KEYS.settings];
    if (area !== 'local' || !change) return;
    const next = resolveSettings(change.newValue);
    setReportInterval(next.playerUpdateInterval);
    isBingeOn = next.bingeWatchEnabled;
    fullscreen.setEnabled(needsPageFullscreen());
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
    } else if (message?.type === PLAYER_MESSAGES.nextAvailable) {
      hasNext = message.hasNext;
      nextButton.setAvailable(hasNext);
      fullscreen.setEnabled(needsPageFullscreen());
    } else if (message?.type === PLAYER_MESSAGES.fullscreenDenied) {
      fullscreen.setEnabled(false);
    }
  });

  reportStart(video, () => isRestored || Date.now() - attachedAt > 2500);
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
