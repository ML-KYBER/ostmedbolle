const off = rules => Object.fromEntries(rules.map(rule => [rule, null]));

export default {
  extends: 'stylelint-config-standard',
  ignoreFiles: [
    '**/node_modules/**',
    'site/kort/lib/**',
    'studio/dist*/**',
    'studio/public/assets/map/maplibre*',
  ],
  rules: {
    // iPhones before iOS 16.4 do not read (width >= 900px), and the shortest colour form gains nothing.
    ...off([
      'alpha-value-notation',
      'color-function-alias-notation',
      'color-function-notation',
      'media-feature-range-notation',
      'property-no-vendor-prefix',
    ]),
    // Spacing is Prettier's job.
    ...off([
      'at-rule-empty-line-before',
      'comment-empty-line-before',
      'custom-property-empty-line-before',
      'declaration-empty-line-before',
      'rule-empty-line-before',
    ]),
    'comment-no-empty': null,
    'declaration-block-no-redundant-longhand-properties': [
      true,
      { ignoreShorthands: ['grid-template', 'overflow', 'place-items', 'place-self'] },
    ],
    'function-url-quotes': 'never',
    // calc() needs the unit in var(--x, 0px).
    'length-zero-no-unit': null,
    'no-descending-specificity': null,
    'number-max-precision': 5,
    // :not(.a):not(.b) weighs more than :not(.a, .b), and the cascade counts on it.
    'selector-not-notation': null,
    'selector-class-pattern': '^[a-zæøå][a-zæøå0-9]*(-[a-zæøå0-9]+)*$',
    'value-keyword-case': ['lower', { camelCaseSvgKeywords: true, ignoreKeywords: ['srgb'] }],
  },
};
