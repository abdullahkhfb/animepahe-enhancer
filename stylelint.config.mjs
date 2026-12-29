// The Google HTML/CSS Style Guide rules a linter can check. Prettier handles
// the formatting: indentation, quotes, leading zeros and line breaks.
export default {
  rules: {
    'declaration-no-important': true,
    'selector-max-id': 0,
    // Hyphenated words. The `plyr__` classes belong to the Kwik player.
    'selector-class-pattern': '^([a-z0-9]+(-[a-z0-9]+)*|plyr__[a-z_-]+)$',
    'selector-no-qualifying-type': [true, {ignore: ['attribute']}],
    'length-zero-no-unit': true,
    'color-hex-length': 'short',
    'function-url-quotes': 'never',
    'shorthand-property-no-redundant-values': true,
    'declaration-block-no-redundant-longhand-properties': true,
    'declaration-block-no-duplicate-properties': true,
    'color-no-invalid-hex': true,
    'property-no-unknown': true,
  },
};
