/**
 * @fileoverview Messages between content scripts and the background script.
 */

export const SKIP_WAIT_MESSAGE = 'AP_SKIP_WAIT';

/** Asks the background to open the Kwik page behind a pahe.win link. */
export interface SkipWaitRequest {
  type: typeof SKIP_WAIT_MESSAGE;
  url: string;
}

/** What happened. `fellBack` means the pahe.win page was opened instead. */
export interface SkipWaitResponse {
  ok: boolean;
  fellBack?: boolean;
  error?: string;
}

/**
 * Messages between the play page and the Kwik frame inside it, sent with
 * `postMessage`. The values match the released extension.
 */
export const PLAYER_MESSAGES = {
  requestTime: 'AP_CW_REQUEST_TIME',
  restoreTime: 'AP_CW_RESTORE_TIME',
  updateTime: 'AP_CW_UPDATE_TIME',
  setRanges: 'AP_IS_SET_RANGES',
  playerReady: 'AP_IS_READY',
  ended: 'AP_BW_ENDED',
  nextAvailable: 'AP_NEXT_AVAILABLE',
  playNext: 'AP_PLAY_NEXT',
  /** The video is on screen, or is waiting for the viewer to press play. */
  started: 'AP_PLAYER_STARTED',
  toggleFullscreen: 'AP_BW_TOGGLE_FULLSCREEN',
  fullscreenDenied: 'AP_BW_FULLSCREEN_DENIED',
} as const;

/** A part of an episode, in seconds. `end` can be unknown. */
export interface TimeRange {
  start: number;
  end: number | null;
}

/** The skippable parts of an episode. */
export interface SkipRanges {
  intro: TimeRange | null;
  outro: TimeRange | null;
  recap: TimeRange | null;
}

/** What the frame needs to offer skipping. */
export interface SkipSetup {
  type: typeof PLAYER_MESSAGES.setRanges;
  ranges: SkipRanges;
  autoSkip: boolean;
  pollMs: number;
  buttonAutoHideMs: number;
  showHighlights: boolean;
}

/** Any message between the page and the frame. */
export type PlayerMessage =
  | SkipSetup
  | {type: typeof PLAYER_MESSAGES.requestTime}
  | {type: typeof PLAYER_MESSAGES.restoreTime; time: number}
  | {type: typeof PLAYER_MESSAGES.updateTime; time: number; duration: number}
  | {type: typeof PLAYER_MESSAGES.playerReady}
  | {type: typeof PLAYER_MESSAGES.ended}
  | {type: typeof PLAYER_MESSAGES.nextAvailable; hasNext: boolean}
  | {type: typeof PLAYER_MESSAGES.playNext}
  | {type: typeof PLAYER_MESSAGES.started}
  | {type: typeof PLAYER_MESSAGES.toggleFullscreen}
  | {type: typeof PLAYER_MESSAGES.fullscreenDenied};

/** Fired on the play page after it switches episodes without reloading. */
export const EPISODE_EVENT = 'ape-episode';
