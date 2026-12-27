// Google TypeScript Style, through gts, plus the rules gts leaves out.
import gts from 'gts';

export default [
  {ignores: ['dist/', 'node_modules/']},
  ...gts,
  {
    files: ['**/*.ts'],
    rules: {
      // Google naming: no underscores at either end, CamelCase throughout.
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'default',
          format: ['camelCase'],
          leadingUnderscore: 'forbid',
          trailingUnderscore: 'forbid',
        },
        {selector: 'import', format: ['camelCase', 'PascalCase']},
        {selector: 'typeLike', format: ['PascalCase']},
        {selector: 'variable', format: ['camelCase', 'UPPER_CASE']},
        // Stored and browser-defined property names can't be changed.
        {selector: ['objectLiteralProperty', 'typeProperty'], format: null},
        // A lone underscore marks an unused parameter.
        {selector: 'parameter', format: null, filter: '^_$'},
      ],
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
