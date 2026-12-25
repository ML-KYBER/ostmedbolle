import { defineConfig } from 'html-validate';

export default defineConfig({
  extends: ['html-validate:recommended'],
  elements: [
    'html5',
    // The ink under the logo and the picture to save get their address from a script.
    { img: { attributes: { src: { required: false } } }, a: { attributes: { download: {} } } },
  ],
  rules: {
    'doctype-style': ['error', { style: 'lowercase' }],
    'aria-label-misuse': ['error', { allowAnyNamable: true }],
    // A table that scrolls sideways is a region of its own, not a section of the text.
    'prefer-native-element': ['error', { exclude: ['region'] }],
    // Scripts fill these in before they are shown, so the file itself has empty headings and buttons.
    'empty-heading': 'off',
    'text-content': 'off',
    'unique-landmark': 'off',
    'dialog-name': 'off',
    // The two search fields answer while you type.
    'wcag/h32': 'off',
  },
});
