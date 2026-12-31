/**
 * @fileoverview Starts the video, seeks to the saved time and reports progress
 * to the play page.
 */

import {PLAYER_MESSAGES, type PlayerMessage} from '../../shared/messages.js';

const PLAY_ATTEMPTS = 30;
const PLAY_RETRY_MS = 500;
const OVERLAY_SELECTOR = '.plyr__control--overlaid';

export function sendToPage(message: PlayerMessage): void {
  window.parent.postMessage(message, '*');
}

/**
 * Autoplays. If the browser only allows it muted, sound is restored as soon as
 * it can be.
 */
export function startPlayback(video: HTMLVideoElement): void {
  let wasAutoMuted = false;
  let hasTriedUnmute = false;

  const muteAndPlay = () => {
    wasAutoMuted = true;
    video.muted = true;
    video.play().catch(() => {});
  };
  const play = () => {
    video.play().catch(() => {
      if (!video.muted) muteAndPlay();
    });
  };
  const unmute = (isGesture: boolean) => {
    if (!wasAutoMuted || !video.muted) return;
    if (!isGesture && hasTriedUnmute) return;
    hasTriedUnmute = true;
    video.muted = false;
    wasAutoMuted = false;
    // The browser may pause an unmuted video it didn't allow.
    setTimeout(() => {
      if (video.paused && !video.ended) muteAndPlay();
    }, 60);
  };

  video.addEventListener('playing', () => unmute(false));
  document.addEventListener('pointerdown', () => unmute(true), true);
  document.addEventListener('keydown', () => unmute(true), true);
  video.addEventListener('loadeddata', play, {once: true});
  video.addEventListener('canplay', play, {once: true});
  play();

  // `paused` turns false as soon as play is asked for, even if it then fails,
  // so only real playback ends the retries.
  let hasPlayed = false;
  video.addEventListener('playing', () => (hasPlayed = true), {once: true});

  let attempts = 0;
  const retry = setInterval(() => {
    if (hasPlayed || ++attempts > PLAY_ATTEMPTS) {
      clearInterval(retry);
      return;
    }
    if (!video.paused) return;
    document.querySelector<HTMLElement>(OVERLAY_SELECTOR)?.click();
    play();
  }, PLAY_RETRY_MS);
}

export function seekTo(video: HTMLVideoElement, time: number): void {
  if (!Number.isFinite(time) || time <= 0) return;
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
    video.currentTime = time;
  } else {
    video.addEventListener('loadedmetadata', () => (video.currentTime = time), {
      once: true,
    });
  }
}

/** Reports the position while playing. Returns a way to change how often. */
export function reportProgress(
  video: HTMLVideoElement,
  intervalMs: number,
  canReport: () => boolean = () => true,
): (nextIntervalMs: number) => void {
  let interval = intervalMs;
  let timer: ReturnType<typeof setInterval> | undefined;

  const report = () => {
    const {currentTime: time, duration} = video;
    if (!duration || !canReport()) return;
    sendToPage({type: PLAYER_MESSAGES.updateTime, time, duration});
  };
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };
  const stopAndReport = () => {
    stop();
    report();
  };
  video.addEventListener('play', () => {
    timer ??= setInterval(report, interval);
  });
  video.addEventListener('pause', stopAndReport);
  video.addEventListener('ended', () => {
    stopAndReport();
    sendToPage({type: PLAYER_MESSAGES.ended});
  });

  return nextIntervalMs => {
    interval = nextIntervalMs;
    if (timer === undefined) return;
    stop();
    timer = setInterval(report, interval);
  };
}
