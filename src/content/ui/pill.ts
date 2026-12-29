/**
 * @fileoverview The small status message in the corner of the page.
 */

import {countdownRing, ICONS} from './icons.js';

/** What the pill shows. */
export interface PillMessage {
  icon?: 'spinner' | 'dot' | keyof typeof ICONS;
  /** Replaces the icon with a countdown ring. */
  countdown?: {secondsLeft: number; total: number};
  action?: {label: string; onClick: () => void};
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

function createLead({icon, countdown}: PillMessage): HTMLSpanElement {
  if (countdown) {
    const {secondsLeft, total} = countdown;
    const count = createElement('ape-pill-count');
    const number = document.createElement('b');
    number.textContent = String(secondsLeft);
    count.append(countdownRing(secondsLeft, total), number);
    return count;
  }
  if (icon === 'dot') return createElement('ape-pill-dot');
  if (icon === 'spinner' || !icon) {
    const spinner = createElement('ape-pill-spin');
    spinner.append(document.createElement('i'));
    return spinner;
  }
  const chip = createElement('ape-pill-chip');
  chip.append(ICONS[icon]());
  return chip;
}

export function showPill(message: PillMessage): void {
  const {text, detail, action, autohideMs = 0} = message;
  let pill = document.getElementById(PILL_ID);
  if (!pill) {
    pill = document.createElement('div');
    pill.id = PILL_ID;
    pill.setAttribute('role', 'status');
    pill.setAttribute('aria-live', 'polite');
  }
  // Only what is inside the full screen element can be seen in full screen.
  const host = document.fullscreenElement ?? document.body;
  if (pill.parentElement !== host) host.append(pill);
  pill.className = `ape-pill ${VISIBLE_CLASS}`;
  pill.replaceChildren(
    createLead(message),
    createElement('ape-pill-label', text),
  );
  if (detail) pill.append(createElement('ape-pill-detail', detail));
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ape-pill-action';
    button.textContent = action.label;
    button.addEventListener('click', action.onClick);
    pill.append(button);
  }

  clearTimeout(hideTimer);
  if (autohideMs > 0) hideTimer = setTimeout(hidePill, autohideMs);
}

export function hidePill(): void {
  clearTimeout(hideTimer);
  document.getElementById(PILL_ID)?.classList.remove(VISIBLE_CLASS);
}
