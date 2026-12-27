import {describe, expect, it} from 'vitest';
import {ADVANCED_SCHEMA} from '../../../src/shared/settings/advanced_schema.js';
import {FEATURE_OPTIONS} from '../../../src/shared/settings/feature_options.js';
import {DEFAULT_SETTINGS} from '../../../src/shared/settings/settings.js';

describe('DEFAULT_SETTINGS', () => {
  it('has a default for every option and advanced setting', () => {
    const items = [
      ...Object.values(FEATURE_OPTIONS).flat(),
      ...ADVANCED_SCHEMA.flatMap(group => [...group.items]),
    ];
    for (const item of items) {
      expect(DEFAULT_SETTINGS).toHaveProperty(item.key, item.default);
    }
  });
});
