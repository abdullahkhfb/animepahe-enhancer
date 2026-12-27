/**
 * @fileoverview The numeric settings on the popup's Advanced tab. Each `key`
 * is a saved setting name, so renaming one loses the user's value.
 */

/** One numeric setting. */
export interface AdvancedSetting {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly default: number;
}

/** A titled group of numeric settings. */
export interface AdvancedGroup {
  readonly group: string;
  readonly items: readonly AdvancedSetting[];
}

/** Every Advanced tab setting, in display order. */
export const ADVANCED_SCHEMA = [
  {
    group: 'Continue Watching',
    items: [
      {
        key: 'cwMaxEntries',
        label: 'Max saved entries',
        description:
          'How many shows are kept in your Continue Watching list before the oldest is dropped.',
        min: 5,
        max: 100,
        step: 1,
        default: 24,
      },
      {
        key: 'cwCardsPerPage',
        label: 'Cards before "Show More"',
        description:
          'How many cards are visible on the homepage before the list collapses.',
        min: 2,
        max: 20,
        step: 1,
        default: 6,
      },
    ],
  },
  {
    group: 'DUB Detector',
    items: [
      {
        key: 'cacheTtlHours',
        label: 'Cache duration (hours)',
        description:
          'How long detected DUB/SUB results (and Smart Search lookups) stay cached before being re-checked.',
        min: 1,
        max: 168,
        step: 1,
        default: 24,
      },
      {
        key: 'dubHomeBatchSize',
        label: 'Homepage scan batch size',
        description:
          'How many homepage cards are checked for dubs at the same time.',
        min: 1,
        max: 10,
        step: 1,
        default: 3,
      },
    ],
  },
  {
    group: 'Network Throttler',
    items: [
      {
        key: 'throttleMinInterval',
        label: 'Min interval between requests (ms)',
        description:
          'Minimum spacing enforced between outgoing requests to animepahe.',
        min: 0,
        max: 2000,
        step: 10,
        default: 120,
      },
      {
        key: 'throttleJitter',
        label: 'Jitter (ms)',
        description:
          "Random variation added on top of the minimum interval, so requests don't go out at a perfectly robotic cadence.",
        min: 0,
        max: 1000,
        step: 10,
        default: 50,
      },
      {
        key: 'throttleMaxConcurrent',
        label: 'Max concurrent requests',
        description: 'How many requests may be in flight at the same time.',
        min: 1,
        max: 20,
        step: 1,
        default: 6,
      },
      {
        key: 'throttleMaxRetries',
        label: 'Max retries on rate limit',
        description:
          'How many times a throttled (429/503) request is retried before giving up.',
        min: 0,
        max: 10,
        step: 1,
        default: 4,
      },
      {
        key: 'throttleBaseBackoff',
        label: 'Base backoff (ms)',
        description:
          'Starting wait time before retrying after a rate-limit response. Doubles with each retry.',
        min: 500,
        max: 30000,
        step: 500,
        default: 3000,
      },
    ],
  },
  {
    group: 'Smart Search',
    items: [
      {
        key: 'ssMinQueryLen',
        label: 'Minimum query length',
        description:
          'Smallest number of typed characters before Smart Search starts looking things up.',
        min: 1,
        max: 10,
        step: 1,
        default: 2,
      },
      {
        key: 'ssDebounceMs',
        label: 'Debounce delay (ms)',
        description: 'How long to wait after you stop typing before searching.',
        min: 0,
        max: 1000,
        step: 10,
        default: 400,
      },
      {
        key: 'ssMaxSynonyms',
        label: 'Max alternate titles queried',
        description:
          'How many AniList synonyms/alt-titles are searched per query.',
        min: 0,
        max: 10,
        step: 1,
        default: 3,
      },
      {
        key: 'ssSynonymDelay',
        label: 'Delay between synonym queries (ms)',
        description:
          "Pause between each alternate-title lookup against animepahe's search.",
        min: 0,
        max: 2000,
        step: 50,
        default: 250,
      },
    ],
  },
  {
    group: 'Player',
    items: [
      {
        key: 'playerUpdateInterval',
        label: 'Progress save interval (ms)',
        description:
          'How often your playback position is saved while a video is playing.',
        min: 500,
        max: 10000,
        step: 250,
        default: 2000,
      },
    ],
  },
  {
    group: 'Intro / Outro Skip',
    items: [
      {
        key: 'introSkipButtonAutoHideMs',
        label: 'Skip button auto-hide (ms)',
        description:
          'How long the manual Skip button stays visible after it appears. 0 keeps it on screen for the whole intro/outro.',
        min: 0,
        max: 30000,
        step: 500,
        default: 8000,
      },
      {
        key: 'introSkipPollMs',
        label: 'Skip-range poll interval (ms)',
        description:
          'How often the video position is checked against the intro/outro timestamps. Lower = snappier skipping but slightly more CPU.',
        min: 100,
        max: 2000,
        step: 50,
        default: 250,
      },
      {
        key: 'introSkipDefaultOpDuration',
        label: 'Default OP duration (s)',
        description:
          'Fallback length used when the database only provides an opening start. Most anime openings are around 90 seconds.',
        min: 0,
        max: 300,
        step: 5,
        default: 90,
      },
      {
        key: 'introSkipDefaultEdDuration',
        label: 'Default ED duration (s)',
        description:
          'Fallback length used when the database only provides an ending start.',
        min: 0,
        max: 300,
        step: 5,
        default: 90,
      },
      {
        key: 'introSkipDbRefreshHours',
        label: 'Timestamp DB refresh (hours)',
        description:
          'How often the open-anime-timestamps database is re-downloaded from GitHub. 168 hours = 1 week.',
        min: 1,
        max: 720,
        step: 1,
        default: 168,
      },
      {
        key: 'introSkipIdCacheHours',
        label: 'ID lookup cache (hours)',
        description:
          'How long AniList -> AniDB ID mappings stay cached before being re-resolved.',
        min: 1,
        max: 720,
        step: 1,
        default: 168,
      },
    ],
  },
  {
    group: 'Browse',
    items: [
      {
        key: 'browseCacheTtlHours',
        label: 'List cache duration (hours)',
        description:
          'How long the genre, theme, season and other filter lists stay cached before Browse downloads them again. These lists rarely change, so a longer time means fewer requests.',
        min: 1,
        max: 720,
        step: 1,
        default: 72,
      },
    ],
  },
  {
    group: 'Schedule',
    items: [
      {
        key: 'scheduleCacheTtlMinutes',
        label: 'Schedule cache (minutes)',
        description:
          "How long this week's airing schedule stays cached before AniList is asked again. Airing times rarely change, so a longer time means fewer requests.",
        min: 5,
        max: 1440,
        step: 5,
        default: 60,
      },
      {
        key: 'scheduleNotifyCheckMinutes',
        label: 'Notification check (minutes)',
        description:
          'How often animepahe is asked whether the shows you follow have a new episode. One request per followed show, shared across tabs.',
        min: 5,
        max: 720,
        step: 5,
        default: 30,
      },
    ],
  },
  {
    group: 'Binge Watch',
    items: [
      {
        key: 'bingeWatchCountdownMs',
        label: 'Countdown before next episode (ms)',
        description:
          'How long the cancelable countdown pill shows before auto-navigating to the next episode. Set to 0 to skip the countdown entirely and jump straight there.',
        min: 0,
        max: 30000,
        step: 500,
        default: 5000,
      },
    ],
  },
] as const satisfies readonly AdvancedGroup[];
