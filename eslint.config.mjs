// Google TypeScript Style, through gts, plus the rules gts leaves out.
import gts from 'gts';

export default [
  {ignores: ['dist/', 'node_modules/']},
  ...gts,
  {
    files: ['**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Use named exports.',
        },
        {
          selector: 'TSModuleDeclaration[kind="namespace"]',
          message: 'Use modules, not namespaces.',
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    rules: {'n/no-unpublished-import': 'off'},
  },
];
