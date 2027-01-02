/**
 * @fileoverview The list of features, and starting and stopping them as the
 * settings change.
 */

import type {FeatureToggles, Settings} from '../../shared/settings/settings.js';
import {BingeWatch} from './binge_watch/binge_watch.js';
import {ContinueWatching} from './continue_watching/continue_watching.js';
import {DubBadges} from './dub_badges/dub_badges.js';
import type {Feature} from './feature.js';
import {IntroSkip} from './intro_skip/intro_skip.js';
import {SkipWait} from './skip_wait/skip_wait.js';

/** How one feature is switched on and configured. */
export interface FeatureEntry {
  name: string;
  enabledKey: keyof FeatureToggles;
  /** Settings the feature reads; changing one restarts it. */
  settingKeys: Array<keyof Settings>;
  create(settings: Settings): Feature;
}

export const FEATURES: FeatureEntry[] = [
  // First, so it is listening before Binge Watch loads the player.
  {
    name: 'continue_watching',
    enabledKey: 'cwEnabled',
    settingKeys: ['cwMaxEntries', 'cwCardsPerPage', 'cwClassicLayout'],
    create: settings => new ContinueWatching(settings),
  },
  {
    name: 'dub_badges',
    enabledKey: 'dubEnabled',
    settingKeys: ['dubHomeScanEnabled', 'dubHomeBatchSize', 'cacheTtlHours'],
    create: settings => new DubBadges(settings),
  },
  {
    name: 'intro_skip',
    enabledKey: 'introSkipEnabled',
    settingKeys: [
      'introSkipAutoSkip',
      'introSkipShowHighlights',
      'introSkipButtonAutoHideMs',
      'introSkipPollMs',
      'introSkipDefaultOpDuration',
      'introSkipDefaultEdDuration',
      'introSkipDbRefreshHours',
      'introSkipIdCacheHours',
    ],
    create: settings => new IntroSkip(settings),
  },
  {
    name: 'binge_watch',
    enabledKey: 'bingeWatchEnabled',
    settingKeys: ['bingeWatchCountdownMs'],
    create: settings => new BingeWatch(settings),
  },
  {
    name: 'skip_wait',
    enabledKey: 'skipWaitEnabled',
    settingKeys: [],
    create: () => new SkipWait(),
  },
];

export class FeatureRunner {
  private readonly running = new Map<string, Feature>();
  private queue = Promise.resolve();
  private settings?: Settings;

  constructor(private readonly features: FeatureEntry[] = FEATURES) {}

  /** Changes are applied one at a time, in the order they were made. */
  apply(next: Settings): Promise<void> {
    this.queue = this.queue.then(() => this.update(next));
    return this.queue;
  }

  private async update(next: Settings): Promise<void> {
    const previous = this.settings;
    this.settings = next;
    for (const entry of this.features) {
      const feature = this.running.get(entry.name);
      const changed = entry.settingKeys.filter(
        key => previous?.[key] !== next[key],
      );
      try {
        if (!next[entry.enabledKey]) {
          await this.stop(entry);
        } else if (!feature) {
          await this.start(entry, next);
        } else if (changed.length && !feature.applySettings?.(next, changed)) {
          await this.stop(entry);
          await this.start(entry, next);
        }
      } catch (error) {
        console.error(`[animepahe-enhancer] ${entry.name} failed:`, error);
      }
    }
  }

  private async start(entry: FeatureEntry, settings: Settings): Promise<void> {
    const feature = entry.create(settings);
    this.running.set(entry.name, feature);
    await feature.start();
  }

  private async stop(entry: FeatureEntry): Promise<void> {
    const feature = this.running.get(entry.name);
    this.running.delete(entry.name);
    await feature?.stop();
  }
}
