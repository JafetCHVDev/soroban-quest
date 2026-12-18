import js from '@eslint/js';
import ts from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  {
    // Global ignore rules
    ignores: [
      'dist',
      'node_modules',
      'playwright-report',
      'test-results',
      'vite.config.ts',
      'playwright.config.js',
    ],
  },
  {
    files: ['vite.config.ts'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parser: tsParser,
      globals: {
        ...globals.node,
      },
    },
    plugins: {
      '@typescript-eslint': ts,
    },
    rules: {
      ...ts.configs.recommended.rules,
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  js.configs.recommended,
  {
    // Target both .js, .jsx, .ts, and .tsx files inside src
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parser: tsParser,
      globals: {
        ...globals.browser, // Defines window, document, localStorage, custom events, etc.
        ...globals.node, // Defines process, require, etc.
        ...globals.jest, // Defines test environments
      },
    },
    plugins: {
      '@typescript-eslint': ts,
      react: react,
      'react-hooks': reactHooks,
    },
    rules: {
      ...ts.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',

      // Custom unused variables setup for both TS and baseline JS files
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],

      'no-console': 'off',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: './systems/storage',
              importNames: ['loadProgress', 'saveProgress', 'resetProgress'],
              message:
                'Read and write progress through GameStateContext (useGameState) instead of importing storage directly.',
            },
            {
              name: '../systems/storage',
              importNames: ['loadProgress', 'saveProgress', 'resetProgress'],
              message:
                'Read and write progress through GameStateContext (useGameState) instead of importing storage directly.',
            },
            {
              name: './storage',
              importNames: ['loadProgress', 'saveProgress', 'resetProgress'],
              message:
                'Read and write progress through GameStateContext (useGameState) instead of importing storage directly.',
            },
            {
              name: '@systems/storage',
              importNames: ['loadProgress', 'saveProgress', 'resetProgress'],
              message:
                'Read and write progress through GameStateContext (useGameState) instead of importing storage directly.',
            },
          ],
        },
      ],
      ...prettier.rules,
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
  },
  {
    files: [
      'src/systems/GameStateContext.tsx',
      'src/systems/storage.js',
      'src/systems/cloudSync.ts',
      'src/types/index.ts',
      'src/**/__tests__/**/*.{js,jsx,ts,tsx}',
    ],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    // Disable no-useless-escape for data files with i18n content (backticks in template strings)
    files: ['src/data/missions.js', 'src/data/campaigns.js'],
    rules: {
      'no-useless-escape': 'off',
    },
  },
  {
    // .jsx files don't use PropTypes — the project relies on TypeScript for type safety.
    files: ['src/**/*.jsx'],
    rules: {
      'react/prop-types': 'off',
    },
  },
];

