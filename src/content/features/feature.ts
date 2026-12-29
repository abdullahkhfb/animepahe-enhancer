/**
 * @fileoverview What every feature provides.
 */

import type {Settings} from '../../shared/settings/settings.js';

export interface Feature {
  start(): void | Promise<void>;
  stop(): void | Promise<void>;
  /** Returns true if applied without needing a restart. */
  applySettings?(settings: Settings, changed: Array<keyof Settings>): boolean;
}
