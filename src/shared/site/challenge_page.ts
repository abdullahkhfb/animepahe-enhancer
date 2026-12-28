/**
 * @fileoverview Cloudflare shows its check at the requested address, so it is
 * recognized by what is on the page.
 */

import {CHALLENGE_SELECTORS} from './selectors.js';

const CHALLENGE_TITLE =
  /^\s*(just a moment|attention required|checking your browser|one moment|verify(ing)? you are human|ddos protection)/i;

export function isChallengePage(page: Document = document): boolean {
  return (
    CHALLENGE_TITLE.test(page.title) ||
    page.querySelector(CHALLENGE_SELECTORS) !== null
  );
}

/** How long `whenSiteReady` waits. */
export interface ReadyOptions {
  challengeTimeoutMs?: number;
  settleMs?: number;
  waitForLoad?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Resolves true once the real page is showing, false if it never does. */
export async function whenSiteReady({
  challengeTimeoutMs = 5 * 60_000,
  settleMs = 800,
  waitForLoad = true,
}: ReadyOptions = {}): Promise<boolean> {
  const start = Date.now();
  while (isChallengePage()) {
    if (Date.now() - start > challengeTimeoutMs) return false;
    await sleep(500);
  }
  if (waitForLoad && document.readyState !== 'complete') {
    await new Promise(resolve =>
      window.addEventListener('load', resolve, {once: true}),
    );
  }
  if (settleMs > 0) await sleep(settleMs);
  // The check can also appear a moment after load.
  return !isChallengePage();
}
