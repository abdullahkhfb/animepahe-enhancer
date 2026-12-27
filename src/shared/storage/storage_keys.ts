/**
 * @fileoverview Every name the extension stores data under. Released values:
 * changing one loses user data.
 */

/** Keys in `chrome.storage.local` that hold a single value. */
export const STORAGE_KEYS = {
  settings: 'ape_settings',
  watchList: 'ape_cw_v1',
  watchSnapshots: 'ape_cw_snaps',
  posterGridView: 'ape_pg_view',
  followedShows: 'ape_sc_notify_v1',
  scheduleViewState: 'ape_sc_state_v1',
  browsePosters: 'ape_br_posters_v1',
  browseLibrary: 'ape_br_lib_v1',
  browseViewState: 'ape_br_state_v1',
  timestampsMeta: 'ape_is_db_meta',
} as const;

/** Prefixes of keys that come in families, mostly caches. */
export const STORAGE_PREFIXES = {
  episodeDub: 'd2_',
  homeDub: 'h3_',
  legacyHomeDub: 'h2_',
  poster: 'p2_',
  smartSearch: 'ape_ss_',
  browseList: 'bl2_',
  scheduleWeek: 'ape_sc_week_',
  animeIds: 'ape_isid_',
} as const;

/** Keys written by earlier releases, to be imported or removed. */
export const LEGACY_KEYS = [
  'ape_bm_v1',
  'ape_bw_lib_v2',
  'ape_bw_lib_v1',
  'bi_library_v1',
] as const;

/** The key of the saved scroll position, in `sessionStorage`. */
export const BROWSE_SCROLL_KEY = 'ape_br_scroll';

/** The IndexedDB database holding the intro and outro timestamps. */
export const TIMESTAMPS_DATABASE = {
  name: 'ape_intro_skip',
  store: 'kv',
  key: 'timestamps_blob',
} as const;
