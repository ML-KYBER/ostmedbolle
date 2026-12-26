import js from '@eslint/js';
import globals from 'globals';
import maxOwnLines from './tools/lint/max-own-lines.js';

const generated = [
  'site/assets/js/doors/scenes/art/',
  'site/assets/js/flugt/atlas.js',
  'site/indeks/data.js',
  'site/kort/{flere,horisonter,kandidater,stationer,steder,stil}.js',
  'site/taarnet/walker/walker-atlas.js',
  'studio/public/assets/map/stil.js',
];
const thirdParty = [
  'site/assets/three/',
  'site/kort/lib/',
  'studio/public/assets/map/maplibre*',
  'studio/public/assets/vendor/',
];

export default [
  { ignores: [...generated, ...thirdParty, 'studio/dist*/', 'test-results/'] },
  js.configs.recommended,
  {
    plugins: { house: { rules: { 'max-own-lines': maxOwnLines } } },
    rules: {
      'house/max-own-lines': ['error', 60],
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-nested-ternary': 'error',
      'no-shadow': 'error',
      'no-unused-vars': ['error', { args: 'after-used' }],
      'one-var': ['error', 'never'],
      complexity: ['error', 15],
      'max-depth': ['error', 4],
      'max-params': ['error', 6],
      'max-lines': ['error', { max: 350, skipBlankLines: true }],
    },
  },
  {
    files: ['site/**/*.js', 'studio/public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.mjs', 'tools/**/*.js', 'eslint.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    // A drawing is a list of shapes in the order they are painted, and a shape takes its corners.
    files: ['tools/art/**/*.js'],
    ignores: ['tools/art/share-image.js'],
    rules: { 'house/max-own-lines': 'off', 'max-params': ['error', 10] },
  },
  {
    // A suite is a script from top to bottom, and its helpers take the page as an argument.
    files: ['tests/**/*.mjs'],
    rules: {
      'no-shadow': 'off',
      'max-lines': ['error', { max: 800, skipBlankLines: true }],
      'house/max-own-lines': ['error', 120],
      complexity: ['error', 25],
    },
  },
];
