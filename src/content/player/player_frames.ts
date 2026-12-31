/**
 * @fileoverview The play page's side of the messaging with the Kwik frame.
 */

import type {PlayerMessage} from '../../shared/messages.js';

const FRAME_SELECTOR = 'iframe[src*="//kwik."]';

function findFrames(): HTMLIFrameElement[] {
  return [...document.querySelectorAll<HTMLIFrameElement>(FRAME_SELECTOR)];
}

/** Lets a frame start playing by itself, with sound. */
export function allowAutoplayIn(frame: Element | null): void {
  frame?.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
}

export function sendToPlayers(message: PlayerMessage): void {
  for (const frame of findFrames()) {
    frame.contentWindow?.postMessage(message, '*');
  }
}

/** Returns the message, only if a player frame on this page sent it. */
export function readPlayerMessage(event: Event): PlayerMessage | undefined {
  const {source, data} = event as MessageEvent<PlayerMessage | undefined>;
  const isPlayer = findFrames().some(frame => frame.contentWindow === source);
  return isPlayer && typeof data?.type === 'string' ? data : undefined;
}
