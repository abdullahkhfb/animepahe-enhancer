export const KEYS = {
  SETTINGS: "ape_settings",
  CONTINUE_WATCHING: "ape_cw_v1",
  CW_SNAPSHOTS: "ape_cw_snaps",
  PG_VIEW: "ape_pg_view",
};

export const CW_MAX_ENTRIES = 24;

export const FEATURE_SUBOPTIONS = {
  cw: [
    {
      key: "cwClassicLayout",
      label: "Classic style",
      note: "Poster cards with titles underneath.",
      default: false,
    },
  ],
  dub: [
    {
      key: "dubHomeScanEnabled",
      label: "Scan homepage cards",
      note: "Also check homepage cards.",
      default: true,
      compact: true,
    },
    {
      key: "dubHomePickerEnabled",
      label: "Choose cards to scan",
      note: "Pick homepage shows and scan them as a queue.",
      default: true,
      child: true,
      compact: true,
      requires: ["dubHomeScanEnabled"],
    },
    {
      key: "dubHomeBatchEnabled",
      label: "Batch scan all cards",
      note: "Scan every visible card automatically.",
      default: false,
      child: true,
      compact: true,
      requires: ["dubHomeScanEnabled"],
    },
    {
      key: "dubPosterGridEnabled",
      label: "Poster grid",
      note: "Latest Releases as poster cards.",
      default: true,
      compact: true,
    },
    {
      key: "dubDubbedViewEnabled",
      label: "Dubbed view",
      note: "Switch to the newest dub of each show.",
      default: true,
      compact: true,
      child: true,
      requires: ["dubHomeScanEnabled", "dubPosterGridEnabled"],
    },
  ],
  is: [
    {
      key: "introSkipAutoSkip",
      label: "Auto-skip automatically",
      note: "Skips instantly, no button.",
      default: false,
    },
    {
      key: "introSkipShowHighlights",
      label: "Highlight on progress bar",
      note: "Color intro, outro and recap.",
      default: true,
    },
  ],
  bw: [],
  br: [],
  sc: [],
};

const FEATURE_SUBOPTIONS_DEFAULTS = Object.fromEntries(
  Object.values(FEATURE_SUBOPTIONS).flatMap((items) =>
    items.map((item) => [item.key, item.default]),
  ),
);

export const ADVANCED_SETTINGS_SCHEMA = [
  {
    group: "Continue Watching",
    items: [
      {
        key: "cwMaxEntries",
        label: "Max saved entries",
        desc: "How many shows are kept in your Continue Watching list before the oldest is dropped.",
        min: 5,
        max: 100,
        step: 1,
        default: 24,
      },
      {
        key: "cwCardsPerPage",
        label: 'Cards before "Show More"',
        desc: "How many cards are visible on the homepage before the list collapses.",
        min: 2,
        max: 20,
        step: 1,
        default: 6,
      },
    ],
  },
  {
    group: "DUB Detector",
    items: [
      {
        key: "cacheTtlHours",
        label: "Cache duration (hours)",
        desc: "How long detected DUB/SUB results (and Smart Search lookups) stay cached before being re-checked.",
        min: 1,
        max: 168,
        step: 1,
        default: 24,
      },
      {
        key: "dubBatchDelay",
        label: "Delay between batches (ms)",
        desc: "Pause inserted between scan batches/rounds so the site isn't hammered.",
        min: 0,
        max: 10000,
        step: 100,
        default: 2000,
      },
      {
        key: "dubHomeBatchSize",
        label: "Homepage scan batch size",
        desc: "How many homepage cards are checked for dubs at the same time.",
        min: 1,
        max: 10,
        step: 1,
        default: 2,
      },
    ],
  },
  {
    group: "Network Throttler",
    items: [
      {
        key: "throttleMinInterval",
        label: "Min interval between requests (ms)",
        desc: "Minimum spacing enforced between outgoing requests to animepahe.",
        min: 0,
        max: 2000,
        step: 10,
        default: 120,
      },
      {
        key: "throttleJitter",
        label: "Jitter (ms)",
        desc: "Random variation added on top of the minimum interval, so requests don't go out at a perfectly robotic cadence.",
        min: 0,
        max: 1000,
        step: 10,
        default: 50,
      },
      {
        key: "throttleMaxConcurrent",
        label: "Max concurrent requests",
        desc: "How many requests may be in flight at the same time.",
        min: 1,
        max: 20,
        step: 1,
        default: 6,
      },
      {
        key: "throttleMaxRetries",
        label: "Max retries on rate limit",
        desc: "How many times a throttled (429/503) request is retried before giving up.",
        min: 0,
        max: 10,
        step: 1,
        default: 4,
      },
      {
        key: "throttleBaseBackoff",
        label: "Base backoff (ms)",
        desc: "Starting wait time before retrying after a rate-limit response. Doubles with each retry.",
        min: 500,
        max: 30000,
        step: 500,
        default: 3000,
      },
    ],
  },
  {
    group: "Smart Search",
    items: [
      {
        key: "ssMinQueryLen",
        label: "Minimum query length",
        desc: "Smallest number of typed characters before Smart Search starts looking things up.",
        min: 1,
        max: 10,
        step: 1,
        default: 2,
      },
      {
        key: "ssDebounceMs",
        label: "Debounce delay (ms)",
        desc: "How long to wait after you stop typing before searching.",
        min: 0,
        max: 1000,
        step: 10,
        default: 400,
      },
      {
        key: "ssMaxSynonyms",
        label: "Max alternate titles queried",
        desc: "How many AniList synonyms/alt-titles are searched per query.",
        min: 0,
        max: 10,
        step: 1,
        default: 3,
      },
      {
        key: "ssSynonymDelay",
        label: "Delay between synonym queries (ms)",
        desc: "Pause between each alternate-title lookup against animepahe's search.",
        min: 0,
        max: 2000,
        step: 50,
        default: 250,
      },
    ],
  },
  {
    group: "Player",
    items: [
      {
        key: "playerUpdateInterval",
        label: "Progress save interval (ms)",
        desc: "How often your playback position is saved while a video is playing.",
        min: 500,
        max: 10000,
        step: 250,
        default: 2000,
      },
    ],
  },
  {
    group: "Intro / Outro Skip",
    items: [
      {
        key: "introSkipButtonAutoHideMs",
        label: "Skip button auto-hide (ms)",
        desc: "How long the manual Skip button stays visible after it appears. 0 keeps it on screen for the whole intro/outro.",
        min: 0,
        max: 30000,
        step: 500,
        default: 8000,
      },
      {
        key: "introSkipPollMs",
        label: "Skip-range poll interval (ms)",
        desc: "How often the video position is checked against the intro/outro timestamps. Lower = snappier skipping but slightly more CPU.",
        min: 100,
        max: 2000,
        step: 50,
        default: 250,
      },
      {
        key: "introSkipDefaultOpDuration",
        label: "Default OP duration (s)",
        desc: "Fallback length used when the database only provides an opening start. Most anime openings are around 90 seconds.",
        min: 0,
        max: 300,
        step: 5,
        default: 90,
      },
      {
        key: "introSkipDefaultEdDuration",
        label: "Default ED duration (s)",
        desc: "Fallback length used when the database only provides an ending start.",
        min: 0,
        max: 300,
        step: 5,
        default: 90,
      },
      {
        key: "introSkipDbRefreshHours",
        label: "Timestamp DB refresh (hours)",
        desc: "How often the open-anime-timestamps database is re-downloaded from GitHub. 168 hours = 1 week.",
        min: 1,
        max: 720,
        step: 1,
        default: 168,
      },
      {
        key: "introSkipIdCacheHours",
        label: "ID lookup cache (hours)",
        desc: "How long AniList -> AniDB ID mappings stay cached before being re-resolved.",
        min: 1,
        max: 720,
        step: 1,
        default: 168,
      },
    ],
  },
  {
    group: "Browse",
    items: [
      {
        key: "browseCacheTtlHours",
        label: "List cache duration (hours)",
        desc: "How long the genre, theme, season and other filter lists stay cached before Browse downloads them again. These lists rarely change, so a longer time means fewer requests.",
        min: 1,
        max: 720,
        step: 1,
        default: 72,
      },
    ],
  },
  {
    group: "Schedule",
    items: [
      {
        key: "scheduleCacheTtlMinutes",
        label: "Schedule cache (minutes)",
        desc: "How long this week's airing schedule stays cached before AniList is asked again. Airing times rarely change, so a longer time means fewer requests.",
        min: 5,
        max: 1440,
        step: 5,
        default: 60,
      },
      {
        key: "scheduleNotifyCheckMinutes",
        label: "Notification check (minutes)",
        desc: "How often animepahe is asked whether the shows you follow have a new episode. One request per followed show, shared across tabs.",
        min: 5,
        max: 720,
        step: 5,
        default: 30,
      },
    ],
  },
  {
    group: "Binge Watch",
    items: [
      {
        key: "bingeWatchCountdownMs",
        label: "Countdown before next episode (ms)",
        desc: "How long the cancelable countdown pill shows before auto-navigating to the next episode. Set to 0 to skip the countdown entirely and jump straight there.",
        min: 0,
        max: 30000,
        step: 500,
        default: 5000,
      },
    ],
  },
];

const ADVANCED_DEFAULTS = Object.fromEntries(
  ADVANCED_SETTINGS_SCHEMA.flatMap((group) =>
    group.items.map((item) => [item.key, item.default]),
  ),
);

export const DEFAULT_SETTINGS = {
  cwEnabled: true,
  dubEnabled: true,
  smartSearchEnabled: true,
  introSkipEnabled: true,
  bingeWatchEnabled: false,
  skipWaitEnabled: true,
  browseEnabled: true,
  scheduleEnabled: true,
  ...FEATURE_SUBOPTIONS_DEFAULTS,
  ...ADVANCED_DEFAULTS,
};

export const storage = {
  async get(key) {
    return (await chrome.storage.local.get(key))[key];
  },

  async set(key, value) {
    return chrome.storage.local.set({ [key]: value });
  },

  async remove(key) {
    return chrome.storage.local.remove(key);
  },

  async keysWithPrefix(prefix) {
    const all = await chrome.storage.local.get(null);
    return Object.keys(all).filter((k) => k.startsWith(prefix));
  },

  async getWithPrefix(prefix) {
    const all = await chrome.storage.local.get(null);
    return Object.fromEntries(
      Object.entries(all).filter(([k]) => k.startsWith(prefix)),
    );
  },

  async getSettings() {
    const saved = await this.get(KEYS.SETTINGS);
    return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
  },

  async setSettings(patch) {
    const current = await this.getSettings();
    const next = { ...current, ...patch };
    await this.set(KEYS.SETTINGS, next);
    return next;
  },

  async getCwList() {
    const raw = await this.get(KEYS.CONTINUE_WATCHING);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  async setCwList(list) {
    return this.set(KEYS.CONTINUE_WATCHING, JSON.stringify(list));
  },

  async clearCwList() {
    return this.remove(KEYS.CONTINUE_WATCHING);
  },
};
