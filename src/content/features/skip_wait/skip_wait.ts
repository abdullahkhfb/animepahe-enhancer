/**
 * @fileoverview Clicking a pahe.win download link opens Kwik directly, without
 * the countdown.
 */

import {Lifecycle} from '../../../shared/lifecycle.js';
import {
  SKIP_WAIT_MESSAGE,
  type SkipWaitRequest,
  type SkipWaitResponse,
} from '../../../shared/messages.js';
import {getPageType} from '../../../shared/site/urls.js';
import {hidePill, showPill} from '../../ui/pill.js';
import type {Feature} from '../feature.js';

const PREFIX = 'Skip Wait failed';

/** The pahe.win link that was clicked, if the click was on one. */
function findPaheLink(
  target: EventTarget | null,
): HTMLAnchorElement | undefined {
  if (!(target instanceof Element)) return undefined;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (!link) return undefined;
  const {protocol, hostname} = new URL(link.href, location.href);
  const isPahe = hostname === 'pahe.win' || hostname.endsWith('.pahe.win');
  return isPahe && protocol === 'https:' ? link : undefined;
}

export class SkipWait implements Feature {
  private lifecycle = new Lifecycle();
  private isBusy = false;

  start(): void {
    this.lifecycle = new Lifecycle();
    // Capture, so this runs before the site's own handlers.
    this.lifecycle.listen(
      document,
      'click',
      event => this.handleClick(event as MouseEvent),
      true,
    );
  }

  stop(): void {
    this.lifecycle.dispose();
    hidePill();
  }

  private handleClick(event: MouseEvent): void {
    if (getPageType(location.pathname) !== 'player') return;
    const {button, ctrlKey, metaKey, shiftKey, altKey} = event;
    if (button !== 0 || ctrlKey || metaKey || shiftKey || altKey) return;
    const link = findPaheLink(event.target);
    if (!link) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    if (this.isBusy) {
      showPill({
        icon: 'spinner',
        text: 'Already working on a link',
        autohideMs: 2500,
      });
      return;
    }
    void this.openKwik(link.href, link.textContent?.trim() ?? '');
  }

  private async openKwik(url: string, label: string): Promise<void> {
    this.isBusy = true;
    showPill({icon: 'spinner', text: 'Getting link', detail: label});
    try {
      const request: SkipWaitRequest = {type: SKIP_WAIT_MESSAGE, url};
      const response: SkipWaitResponse | undefined =
        await chrome.runtime.sendMessage(request);
      if (response?.ok) {
        showPill({icon: 'check', text: 'Opened kwik', autohideMs: 2500});
      } else if (response?.fellBack) {
        showPill({
          icon: 'dot',
          text: 'Opened the normal page',
          detail: 'link not found',
          autohideMs: 5000,
        });
      } else {
        this.showFailure(response?.error ?? 'unknown error');
      }
    } catch (error) {
      console.error('[animepahe-enhancer] Skip Wait:', error);
      this.showFailure('extension not responding');
    } finally {
      this.isBusy = false;
    }
  }

  private showFailure(detail: string): void {
    showPill({icon: 'dot', text: PREFIX, detail, autohideMs: 5000});
  }
}
