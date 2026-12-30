import cypress from 'eslint-plugin-cypress';
import chaiFriendly from 'eslint-plugin-chai-friendly';
import sonarjs from 'eslint-plugin-sonarjs';
import customPlugin from './eslint-plugin-custom-rules/index.js';
import js from '@eslint/js';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({
  baseDirectory: import.meta.dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

// Enable every custom rule registered in the plugin's index.js so the config
// can never drift out of sync with the registered rule set. Rules default to
// 'error'; list only the exceptions here.
const customRuleSeverityOverrides = {
  'find-unused-examples': 'warn',
  'verify-req-config': 'warn',
};
const customRules = Object.fromEntries(Object.keys(customPlugin.rules).map((name) => [`custom/${name}`, customRuleSeverityOverrides[name] ?? 'error']));

// The project's own globals (selectors, l10n, utils…), read from the file that sets them, so a new page object needs no
// change here. The file is absent when only the ESLint module is installed.
const supportFile = fileURLToPath(new URL('cypress/support/e2e.js', import.meta.url));
const supportSource = existsSync(supportFile) ? readFileSync(supportFile, 'utf8') : '';
const projectGlobals = Object.fromEntries([...supportSource.matchAll(/^global\.(\w+)\s*=/gm)].map(([, name]) => [name, 'readonly']));

export default [
  {
    ignores: ['**/node_modules', '**/dist', '**/cypress/reports', '**/*.d.ts'],
  },
  ...compat.extends('plugin:chai-friendly/recommended', 'plugin:prettier/recommended'),
  // The SonarQube JavaScript rules (SonarJS), so lint and the pre-commit hook report what a Sonar scan would.
  sonarjs.configs.recommended,
  {
    plugins: {
      cypress,
      custom: customPlugin,
      'chai-friendly': chaiFriendly,
    },
    rules: {
      'prettier/prettier': 'warn',
      semi: ['error', 'always'],
      'no-multi-spaces': 'error',
      'no-multiple-empty-lines': 'error',
      'no-unused-vars': 'error',
      'no-use-before-define': 'error',
      'cypress/no-assigning-return-values': 'error',
      'cypress/no-unnecessary-waiting': 'error',
      'cypress/assertion-before-screenshot': 'warn',
      'cypress/no-force': 'warn',
      'cypress/no-async-tests': 'error',
      'cypress/unsafe-to-chain-command': 'error',
      'no-unused-expressions': 'warn',
      'chai-friendly/no-unused-expressions': 'error',
      ...customRules,
    },
  },
  {
    files: ['cypress/**/*.js'],
    languageOptions: {
      globals: { ...cypress.configs.globals.languageOptions.globals, ...projectGlobals, global: 'readonly', module: 'writable' },
    },
    rules: { 'no-undef': 'error' },
  },
  {
    files: ['cypress/integration/**/*.spec.js', 'cypress/e2e/**/*.spec.js'],
    rules: {
      'no-magic-numbers': ['warn', { ignore: [0, 1, -1], ignoreArrayIndexes: true }],
    },
  },
  // SonarJS rules that do not fit this framework, each for the stated reason:
  {
    // The CLI and the parallel runner start npm, npx, and git by name from the user's PATH on purpose; scripts/git-exec-lib.js
    // resolves git from fixed directories where it matters.
    files: ['bin/**/*.js', 'scripts/parallel-cypress-runner.js'],
    rules: { 'sonarjs/no-os-command-from-path': 'off' },
  },
  {
    // Specs assert through commands (verify… helpers), which the rule cannot see, and skip blocked checks with it.skip and
    // req bugs on purpose.
    files: ['cypress/integration/**/*.spec.js', 'cypress/e2e/**/*.spec.js'],
    rules: { 'sonarjs/assertions-in-tests': 'off', 'sonarjs/no-skipped-tests': 'off' },
  },
];
