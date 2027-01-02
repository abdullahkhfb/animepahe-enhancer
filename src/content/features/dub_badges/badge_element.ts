/**
 * @fileoverview The badges themselves.
 */

import {ICONS} from '../../ui/icons.js';
import type {DubStats} from './audio_lookup.js';

/** Every element this feature adds. */
export const BADGE_SELECTOR =
  '.ape-dub-badge, .ape-dub-spin, .ape-dub-inline, .ape-sub-inline, ' +
  '.ape-dub-summary';

function createSpan(className: string, text = ''): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

/** Marks a card that is being looked up. */
export function scanChip(): HTMLSpanElement {
  const chip = createSpan('ape-dub-spin');
  chip.append(createSpan('ape-dub-ring'), 'SCANNING');
  return chip;
}

export function episodeBadge(dubbed: boolean): HTMLSpanElement {
  const badge = createSpan(
    dubbed ? 'ape-dub-badge' : 'ape-dub-badge ape-sub-badge',
  );
  if (dubbed) badge.append(ICONS.mic(), 'DUB');
  else badge.textContent = 'SUB ONLY';
  return badge;
}

export function showBadge({dubs, total}: DubStats): HTMLSpanElement {
  if (!dubs) return episodeBadge(false);
  const badge = createSpan('ape-dub-badge');
  badge.title = `${dubs} of ${total} episodes dubbed`;
  const fill = document.createElement('b');
  fill.style.width = `${Math.min(100, Math.round((dubs / total) * 100))}%`;
  const meter = createSpan('ape-dub-meter');
  meter.append(fill);
  badge.append(ICONS.mic(), `${dubs}/${total}`, meter);
  return badge;
}

export function headingBadge(dubbed: boolean): HTMLSpanElement {
  const badge = createSpan(dubbed ? 'ape-dub-inline' : 'ape-sub-inline');
  if (dubbed) badge.append(ICONS.mic(), 'DUB');
  else badge.textContent = 'SUB ONLY';
  return badge;
}

export function summaryBadge(dubs: number, total: number): HTMLSpanElement {
  const summary = createSpan('ape-dub-summary');
  summary.title = `${dubs} of ${total} episodes have an English dub`;
  summary.append(ICONS.mic(), `${dubs} of ${total} dubbed`);
  return summary;
}
