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
