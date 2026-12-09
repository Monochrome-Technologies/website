// Prettier owns formatting, so this only checks for real CSS errors.
export default {
  extends: ['stylelint-config-recommended', 'stylelint-config-html/astro'],
  ignoreFiles: ['dist/**', '.astro/**', 'node_modules/**', 'docs/**'],
  rules: {
    // Astro uses :global() to opt a selector out of component scoping.
    'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global'] }],
  },
};
