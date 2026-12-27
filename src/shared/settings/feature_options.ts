/**
 * @fileoverview The per-feature switches shown under each feature in the popup.
 * Each `key` is a saved setting name, so renaming one loses the user's choice.
 */

/** One switch belonging to a feature. */
export interface FeatureOption {
  readonly key: string;
  readonly label: string;
  readonly note: string;
  readonly default: boolean;
  readonly compact?: boolean;
  readonly child?: boolean;
  readonly requires?: readonly string[];
}

/** Switches grouped by the popup's feature id. */
export const FEATURE_OPTIONS = {
  cw: [
    {
      key: 'cwClassicLayout',
      label: 'Classic style',
      note: 'Poster cards with titles underneath.',
      default: false,
    },
  ],
  dub: [
    {
      key: 'dubHomeScanEnabled',
      label: 'Scan homepage cards',
      note: 'Also check homepage cards.',
      default: true,
      compact: true,
    },
    {
      key: 'dubPosterGridEnabled',
      label: 'Poster grid',
      note: 'Latest Releases as poster cards.',
      default: true,
      compact: true,
    },
    {
      key: 'dubDubbedViewEnabled',
      label: 'Dubbed view',
      note: 'Switch to the newest dub of each show.',
      default: true,
      compact: true,
      child: true,
      requires: ['dubHomeScanEnabled', 'dubPosterGridEnabled'],
    },
  ],
  is: [
    {
      key: 'introSkipAutoSkip',
      label: 'Auto-skip automatically',
      note: 'Skips instantly, no button.',
      default: false,
    },
    {
      key: 'introSkipShowHighlights',
      label: 'Highlight on progress bar',
      note: 'Color intro, outro and recap.',
      default: true,
    },
  ],
  bw: [],
  br: [],
  sc: [],
} as const satisfies Record<string, readonly FeatureOption[]>;
