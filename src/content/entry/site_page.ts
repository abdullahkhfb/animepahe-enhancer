/**
 * @fileoverview Runs on every animepahe page.
 */

import {requestThrottler} from '../../shared/request_throttler.js';
import {
  resolveSettings,
  type Settings,
} from '../../shared/settings/settings.js';
import {whenSiteReady} from '../../shared/site/challenge_page.js';
import {getPageType} from '../../shared/site/urls.js';
import {loadSettings} from '../../shared/storage/storage.js';
import {STORAGE_KEYS} from '../../shared/storage/storage_keys.js';
import {FeatureRunner} from '../features/feature_registry.js';
import {setUpNextEpisode} from '../player/next_episode.js';
import {setUpWatchFrame} from '../player/watch_frame.js';
import {isWatchFrame} from '../player/watch_mode.js';

function applyThrottlerSettings(settings: Settings): void {
  requestThrottler.updateOptions({
    minInterval: settings.throttleMinInterval,
    jitter: settings.throttleJitter,
    maxConcurrent: settings.throttleMaxConcurrent,
    maxRetries: settings.throttleMaxRetries,
    baseBackoff: settings.throttleBaseBackoff,
  });
}

async function main(): Promise<void> {
  // The home page only needs its markup; other pages wait for the load event.
  // The viewer must not wait for the page's ads and images either.
  const isQuick = isWatchFrame() || getPageType(location.pathname) === 'home';
  const isReady = await whenSiteReady({
    settleMs: isQuick ? 0 : 800,
    waitForLoad: !isQuick,
  });
  if (!isReady) return;

  const runner = new FeatureRunner();
  const apply = (settings: Settings) => {
    applyThrottlerSettings(settings);
    return runner.apply(settings);
  };
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[STORAGE_KEYS.settings];
    if (area === 'local' && change) {
      void apply(resolveSettings(change.newValue));
    }
  });
  if (getPageType(location.pathname) === 'player') setUpNextEpisode();
  await apply(await loadSettings());
  // After the features, which must be listening before the player loads.
  if (isWatchFrame()) setUpWatchFrame();
}

// Runs in frames only for the viewer, not for any other embedded page.
if (window === window.top || isWatchFrame()) void main();
