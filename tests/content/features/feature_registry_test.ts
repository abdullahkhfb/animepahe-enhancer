import {describe, expect, it, vi} from 'vitest';
import {FeatureRunner} from '../../../src/content/features/feature_registry.js';
import {DEFAULT_SETTINGS} from '../../../src/shared/settings/settings.js';

describe('FeatureRunner', () => {
  it('starts and stops a feature as its switch changes', async () => {
    const feature = {start: vi.fn(), stop: vi.fn()};
    const runner = new FeatureRunner([
      {
        name: 'fake',
        enabledKey: 'skipWaitEnabled',
        settingKeys: [],
        create: () => feature,
      },
    ]);

    await runner.apply(DEFAULT_SETTINGS);
    await runner.apply(DEFAULT_SETTINGS);
    await runner.apply({...DEFAULT_SETTINGS, skipWaitEnabled: false});

    expect(feature.start).toHaveBeenCalledTimes(1);
    expect(feature.stop).toHaveBeenCalledTimes(1);
  });
});
