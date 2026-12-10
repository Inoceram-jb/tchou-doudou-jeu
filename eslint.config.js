import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'node_modules',
      'public',
      'Kenney',
      'scripts',
      'captures',
      '.gate',
      '.claude',
      'test-results',
      'playwright-report',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: {
      // GDD §5.1 : toute génération passe par le PRNG seedé (core/Rng).
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Math.random est interdit : utiliser core/Rng (seedé, sous-flux via fork).',
        },
      ],
      // Paramètre volontairement inutilisé (signature stable) : préfixe « _ ».
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // Addendum 0.1.1 §3 : 500 lignes de code au plus par fichier de src/ (tests exclus).
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      // Complexité cyclomatique : avertissement au-delà de 20 ; découper au fil de l'eau.
      complexity: ['warn', 20],
    },
  },
  prettier,
);
