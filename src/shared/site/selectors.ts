/**
 * @fileoverview Every animepahe selector. See the site structure notes before
 * changing one.
 */

/** Selectors on the play page. */
export const PLAY_SELECTORS = {
  title: '.theatre-info h1 > a',
  heading: '.theatre-info h1',
  poster: '.theatre-info .anime-poster img',
  episodeMenu: '#episodeMenu',
  activeEpisode: '#scrollArea .active',
  episodeLinks: '#scrollArea .dropdown-item',
  releases: '#resolutionMenu .dropdown-item[data-src]',
  previousLink: 'div.prequel > a[href]',
  nextLink: 'div.sequel > a[href]',
  clickToLoad: '.click-to-load',
} as const;

/** Selectors for episode cards and their pagination. */
export const LISTING_SELECTORS = {
  card: '.episode-list .episode-wrap',
  snapshot: '.episode-snapshot img',
  playLink: 'a.play',
  animeTitle: '.episode-title > a',
  completedMark: '.episode-number.text-success',
  currentPage: 'li.page-item.active > span.page-link',
  previousPage: 'li.page-item:not(.disabled) > a.prev-page',
  nextPage: 'li.page-item:not(.disabled) > a.next-page',
} as const;

/** Selectors for the anime index and filtered list pages. */
export const INDEX_SELECTORS = {
  column: '.col-12',
  animeLink: "a[href*='/anime/']",
  badge: ".badge, [class*='badge']",
  notContent:
    'header, nav, footer, .search-results, .navbar, ' +
    '#ape-br-root, #ape-cw-section',
} as const;

/** Signs of a Cloudflare check. The IDs cover kinds not yet captured. */
export const CHALLENGE_SELECTORS = [
  '.ray-id',
  'script[src*="/chl_page/"]',
  '#challenge-form',
  '#challenge-running',
  '#challenge-stage',
  '#cf-challenge-running',
  '.cf-browser-verification',
  '#cf-error-details',
].join(',');

/** The site's menu. */
export const NAV_SELECTORS = {
  links: '.main-nav a[href], header a[href], nav a[href]',
  notMenu: '.search-results, .nav-search',
} as const;
