/**
 * @fileoverview The small status message in the corner of the page.
 */

import {checkIcon} from './icons.js';

/** What the pill shows. */
export interface PillMessage {
  icon: 'spinner' | 'check' | 'dot';
  text: string;
  detail?: string;
  /** 0 keeps the pill up. */
  autohideMs?: number;
}

const PILL_ID = 'ape-pill';
const VISIBLE_CLASS = 'ape-pill-visible';
let hideTimer: ReturnType<typeof setTimeout> | undefined;

function createElement(className: string, text = ''): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

function createLead(icon: PillMessage['icon']): HTMLSpanElement {
  if (icon === 'dot') return createElement('ape-pill-dot');
  if (icon === 'spinner') {
    const spinner = createElement('ape-pill-spin');
    spinner.append(document.createElement('i'));
    return spinner;
  }
  const chip = createElement('ape-pill-chip');
  chip.append(checkIcon(12));
  return chip;
}

export function showPill({
  icon,
  text,
  detail,
  autohideMs = 0,
}: PillMessage): void {
  let pill = document.getElementById(PILL_ID);
  if (!pill) {
    pill = document.createElement('div');
    pill.id = PILL_ID;
    pill.setAttribute('role', 'status');
    pill.setAttribute('aria-live', 'polite');
    document.body.append(pill);
  }
  pill.className = `ape-pill ${VISIBLE_CLASS}`;
  pill.replaceChildren(createLead(icon), createElement('ape-pill-label', text));
  if (detail) pill.append(createElement('ape-pill-detail', detail));

  clearTimeout(hideTimer);
  if (autohideMs > 0) hideTimer = setTimeout(hidePill, autohideMs);
}

export function hidePill(): void {
  clearTimeout(hideTimer);
  document.getElementById(PILL_ID)?.classList.remove(VISIBLE_CLASS);
}
