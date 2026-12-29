/**
 * @fileoverview Extension background script.
 */

import {
  SKIP_WAIT_MESSAGE,
  type SkipWaitRequest,
  type SkipWaitResponse,
} from '../shared/messages.js';
import {isPaheLink, resolveKwikUrl} from './pahewin_resolver.js';

async function skipWait(
  url: unknown,
  sender: chrome.tabs.Tab | undefined,
): Promise<SkipWaitResponse> {
  if (!isPaheLink(url)) return {ok: false, error: 'Not a pahe.win link'};
  // Open beside the tab that asked.
  const position = sender ? {index: sender.index + 1} : {};
  try {
    const kwikUrl = await resolveKwikUrl(url);
    await chrome.tabs.create({url: kwikUrl, active: true, ...position});
    return {ok: true};
  } catch (error) {
    console.warn('[animepahe-enhancer] Skip Wait opened pahe.win:', error);
    await chrome.tabs.create({url, active: true, ...position});
    return {ok: false, fellBack: true, error: String(error)};
  }
}

chrome.runtime.onMessage.addListener(
  (message: Partial<SkipWaitRequest> | undefined, sender, sendResponse) => {
    if (message?.type !== SKIP_WAIT_MESSAGE) return false;
    skipWait(message.url, sender.tab)
      .then(sendResponse)
      .catch((error: unknown) =>
        sendResponse({ok: false, error: String(error)}),
      );
    // Keeps the channel open for the reply.
    return true;
  },
);
