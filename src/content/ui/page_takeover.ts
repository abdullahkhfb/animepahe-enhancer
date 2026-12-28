/**
 * @fileoverview Adds a tab, such as Browse, to the site's menu and handles
 * moving between it and the site's own anime page.
 */

import {NAV_SELECTORS} from '../../shared/site/selectors.js';

/** The event announcing that the address changed. */
export const ROUTE_EVENT = 'ape-route';

/** What makes one tab different from another. */
export interface NavTabOptions {
  /** The address hash and label, such as `browse`. */
  name: string;
  /** Element ID and class, such as `ape-br-nav`. */
  className: string;
  /** Places the tab after this one, if it is in the menu. */
  afterId?: string;
  /** True while the tab's page is showing. */
  isShowing: () => boolean;
}

function isIndexPath(): boolean {
  return /^\/anime\/?$/.test(location.pathname);
}

function isPlainClick(event: MouseEvent): boolean {
  const {button, ctrlKey, metaKey, shiftKey, altKey} = event;
  return button === 0 && !ctrlKey && !metaKey && !shiftKey && !altKey;
}

function navigate(path: string): void {
  history.pushState(null, '', path);
  window.dispatchEvent(new Event(ROUTE_EVENT));
}

function innerLink(item: Element): HTMLElement | null {
  return item.tagName === 'A' ? (item as HTMLElement) : item.querySelector('a');
}

function findAnimeLink(): HTMLAnchorElement | undefined {
  const links = document.querySelectorAll<HTMLAnchorElement>(
    NAV_SELECTORS.links,
  );
  return [...links].find(link => {
    if (link.closest(NAV_SELECTORS.notMenu)) return false;
    const path = new URL(link.getAttribute('href') ?? '', location.href)
      .pathname;
    return (
      /^anime$/i.test(link.textContent?.trim() ?? '') ||
      /^\/anime\/?$/i.test(path)
    );
  });
}

/** Writes `name` in the same letter case as `sample`. */
function matchCase(name: string, sample: string): string {
  if (sample === sample.toUpperCase() && /[A-Z]/.test(sample)) {
    return name.toUpperCase();
  }
  const first = sample.charAt(0);
  return first !== first.toLowerCase()
    ? name.charAt(0).toUpperCase() + name.slice(1)
    : name;
}

/** One added menu tab. Call `add` again if the site redraws its menu. */
export class NavTab {
  private tab?: HTMLElement;
  private animeItem?: Element;
  private animeWasActive = false;
  private listeners = new AbortController();

  constructor(private readonly options: NavTabOptions) {}

  /** Copies the site's "anime" item, so the tab matches it. */
  add(): void {
    const {name, className, afterId, isShowing} = this.options;
    if (document.getElementById(className)) return;
    const anime = findAnimeLink();
    if (!anime) return;
    const item = anime.closest('li') ?? anime;
    const tab = item.cloneNode(true) as HTMLElement;
    const link = innerLink(tab) as HTMLAnchorElement | null;
    if (!link) return;

    tab.id = className;
    // The item being copied may be highlighted, or styled as another tab.
    tab.classList.remove('active');
    for (const existing of [...tab.classList]) {
      if (existing.startsWith('ape-')) tab.classList.remove(existing);
    }
    tab.classList.add(className);
    link.classList.remove('active');
    link.removeAttribute('target');
    link.removeAttribute('aria-current');
    const base = new URL(anime.getAttribute('href') ?? '/anime', location.href);
    link.href = `${base.pathname.replace(/\/$/, '') || '/anime'}#${name}`;

    const label = matchCase(name, anime.textContent?.trim() ?? '');
    const holder =
      [...link.querySelectorAll('*')].find(
        node => !node.children.length && node.textContent?.trim(),
      ) ?? link;
    holder.textContent = label;
    link.title = label.toLowerCase();

    this.listeners.abort();
    this.listeners = new AbortController();
    const {signal} = this.listeners;
    link.addEventListener(
      'click',
      event => {
        if (!isIndexPath() || !isPlainClick(event)) return;
        event.preventDefault();
        if (location.hash !== `#${name}`) {
          navigate(`${location.pathname}${location.search}#${name}`);
        }
      },
      {signal},
    );
    anime.addEventListener(
      'click',
      event => {
        if (!isShowing() || !isIndexPath() || !isPlainClick(event)) return;
        event.preventDefault();
        navigate(`${location.pathname}${location.search}`);
      },
      {signal},
    );

    const after = (afterId && document.getElementById(afterId)) || item;
    after.after(tab);
    this.tab = tab;
    this.animeItem = item;
  }

  /** Highlights this tab in place of "anime", or undoes that. */
  setActive(active: boolean): void {
    const {tab, animeItem} = this;
    if (!tab) return;
    const link = innerLink(tab);
    tab.classList.toggle('active', active);
    tab.classList.toggle(`${this.options.className}-active`, active);
    link?.classList.toggle('active', active);
    link?.toggleAttribute('aria-current', active);
    if (!animeItem) return;
    const targets = [animeItem, innerLink(animeItem)];
    if (active) {
      this.animeWasActive ||= animeItem.classList.contains('active');
      targets.forEach(target => target?.classList.remove('active'));
    } else if (this.animeWasActive) {
      targets.forEach(target => target?.classList.add('active'));
      this.animeWasActive = false;
    }
  }

  remove(): void {
    this.setActive(false);
    this.listeners.abort();
    this.tab?.remove();
    this.tab = undefined;
    this.animeItem = undefined;
  }
}
