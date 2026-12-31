/**
 * @fileoverview The full screen viewer shows the play page in a frame. These
 * are the parts both sides of it share.
 */

/** The viewer frame's `window.name`. */
export const WATCH_FRAME_NAME = 'ape-watch';

/** Messages from the play page in the viewer to the page holding it. */
export const WATCH_MESSAGES = {
  ready: 'AP_WATCH_READY',
  started: 'AP_WATCH_STARTED',
  toggleFullscreen: 'AP_WATCH_TOGGLE_FULLSCREEN',
} as const;

export function isWatchFrame(): boolean {
  return window !== window.parent && window.name === WATCH_FRAME_NAME;
}

export function sendToViewer(type: string): void {
  window.parent.postMessage({type}, location.origin);
}
