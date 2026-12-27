/**
 * @fileoverview The saved settings object. Property names are the stored
 * names, so they stay as released even where a fuller word would read better.
 */

import {ADVANCED_SCHEMA} from './advanced_schema.js';
import {FEATURE_OPTIONS} from './feature_options.js';

type FeatureOptionKey =
  (typeof FEATURE_OPTIONS)[keyof typeof FEATURE_OPTIONS][number]['key'];
type AdvancedKey = (typeof ADVANCED_SCHEMA)[number]['items'][number]['key'];

/** The on/off switch of each feature. */
export interface FeatureToggles {
  cwEnabled: boolean;
  dubEnabled: boolean;
  smartSearchEnabled: boolean;
  introSkipEnabled: boolean;
  bingeWatchEnabled: boolean;
  skipWaitEnabled: boolean;
  browseEnabled: boolean;
  scheduleEnabled: boolean;
}

/** Every saved setting. */
export type Settings = FeatureToggles &
  Record<FeatureOptionKey, boolean> &
  Record<AdvancedKey, number>;

const TOGGLE_DEFAULTS: FeatureToggles = {
  cwEnabled: true,
  dubEnabled: true,
  smartSearchEnabled: true,
  introSkipEnabled: true,
  bingeWatchEnabled: false,
  skipWaitEnabled: true,
  browseEnabled: true,
  scheduleEnabled: true,
};

const OPTION_DEFAULTS = Object.values(FEATURE_OPTIONS)
  .flat()
  .map(option => [option.key, option.default] as const);

const ADVANCED_DEFAULTS = ADVANCED_SCHEMA.flatMap(group =>
  group.items.map(item => [item.key, item.default] as const),
);

/** The settings of a fresh install. */
export const DEFAULT_SETTINGS = {
  ...TOGGLE_DEFAULTS,
  ...Object.fromEntries(OPTION_DEFAULTS),
  ...Object.fromEntries(ADVANCED_DEFAULTS),
  // Object.fromEntries loses the key names; a test checks them.
} as Readonly<Settings>;

/** Settings of removed features, dropped when saved data is read. */
const REMOVED_KEYS = ['dubHomePickerEnabled', 'dubHomeBatchEnabled'];

/** Merges saved settings over the defaults. */
export function resolveSettings(saved: unknown): Settings {
  const merged: Record<string, unknown> = {
    ...DEFAULT_SETTINGS,
    ...(typeof saved === 'object' ? saved : {}),
  };
  for (const key of REMOVED_KEYS) delete merged[key];
  return merged as unknown as Settings;
}
