/**
 * @fileoverview The Continue Watching section of the home page.
 */

import type {WatchEntry} from '../../../shared/storage/saved_data.js';
import {type CardActions, createCard} from './continue_card.js';

export const SECTION_CLASS = 'ape-cw-section';

/** Popup choices that change how the section looks. */
export interface SectionOptions {
  isClassic: boolean;
  cardsPerPage: number;
}

/** What the section can ask for. */
export interface SectionActions extends CardActions {
  clear(): void;
}

function createButton(text: string, extra = ''): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `ape-cw-btn ${extra}`.trim();
  button.textContent = text;
  return button;
}

/** Updates the count and hides cards past the first page. */
export function refreshSection(section: Element, cardsPerPage: number): void {
  const cards = [...section.querySelectorAll('.ape-cw-card')];
  cards.forEach((card, index) =>
    card.classList.toggle('ape-cw-extra', index >= cardsPerPage),
  );
  const count = section.querySelector('.ape-cw-count');
  if (count) count.textContent = String(cards.length);
  const toggle = section.querySelector<HTMLButtonElement>('.ape-cw-toggle');
  if (toggle) toggle.hidden = cards.length <= cardsPerPage;
  if (!cards.length) section.remove();
}

/** "Clear all" asks first, in a box beside the button. */
function createClearControl(
  section: HTMLElement,
  clear: () => void,
): [HTMLButtonElement, HTMLDivElement] {
  const trigger = createButton('Clear all', 'danger');
  const box = document.createElement('div');
  box.className = 'ape-cw-confirm';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-label', 'Clear Continue Watching');
  box.hidden = true;
  const text = document.createElement('p');
  text.className = 'ape-cw-confirm-text';
  text.textContent = 'Clear everything from Continue Watching?';
  const cancel = createButton('Cancel');
  const confirm = createButton('Clear all', 'primary');
  const actions = document.createElement('div');
  actions.className = 'ape-cw-confirm-actions';
  actions.append(cancel, confirm);
  box.append(text, actions);

  const setOpen = (isOpen: boolean) => {
    box.hidden = !isOpen;
    trigger.classList.toggle('is-open', isOpen);
    trigger.setAttribute('aria-expanded', String(isOpen));
    (isOpen ? cancel : trigger).focus();
  };
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => setOpen(!!box.hidden));
  cancel.addEventListener('click', () => setOpen(false));
  confirm.addEventListener('click', () => {
    clear();
    section.remove();
  });
  section.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !box.hidden) setOpen(false);
  });
  return [trigger, box];
}

export function createSection(
  list: WatchEntry[],
  {isClassic, cardsPerPage}: SectionOptions,
  actions: SectionActions,
): HTMLElement {
  const section = document.createElement('section');
  section.className = SECTION_CLASS;
  section.classList.toggle('ape-cw-classic', isClassic);
  section.setAttribute('aria-label', 'Continue Watching');

  const heading = document.createElement('h2');
  heading.className = 'ape-cw-heading';
  heading.textContent = 'Continue Watching';
  const count = document.createElement('span');
  count.className = 'ape-cw-count';
  const titleRow = document.createElement('div');
  titleRow.className = 'ape-cw-title-row';
  titleRow.append(heading, count);

  const grid = document.createElement('div');
  grid.className = 'ape-cw-grid collapsed';
  grid.append(...list.map(entry => createCard(entry, isClassic, actions)));

  const toggle = createButton('Show more', 'ape-cw-toggle');
  toggle.addEventListener('click', () => {
    const isCollapsed = grid.classList.toggle('collapsed');
    toggle.textContent = isCollapsed ? 'Show more' : 'Show less';
  });
  const [clearButton, confirmBox] = createClearControl(section, actions.clear);
  const controls = document.createElement('div');
  controls.className = 'ape-cw-controls';
  controls.append(toggle, clearButton);
  const header = document.createElement('div');
  header.className = 'ape-cw-header';
  header.append(titleRow, controls, confirmBox);

  section.append(header, grid);
  refreshSection(section, cardsPerPage);
  return section;
}
