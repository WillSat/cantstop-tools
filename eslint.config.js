import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const appGlobals = {
  ...globals.browser,
  ...globals.worker,
  ...globals.es2022,
};

export default tseslint.config(
  {
    name: 'cantstop/ignores',
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'blob-report/**',
      '.wrangler/**',
      // Static assets, generated AI runtime/model files and externalized boot
      // scripts are copied verbatim and verified by scripts/verify-csp.mjs and
      // scripts/verify-build.mjs instead of being linted.
      'public/**',
    ],
  },
  {
    name: 'cantstop/node-js',
    files: ['scripts/**/*.{js,mjs,cjs}', '*.config.{js,mjs,cjs}'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },
  {
    // scripts/sw-template.js is a classic service-worker script injected into
    // dist/sw.js by scripts/build-sw.mjs.
    name: 'cantstop/service-worker-template',
    files: ['scripts/sw-template.js'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: {
        ...globals.worker,
        ...globals.serviceworker,
        ...globals.browser,
        // Replaced with a concrete JSON array by scripts/build-sw.mjs.
        __SHELL__: 'readonly',
      },
    },
  },
  {
    name: 'cantstop/typescript',
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: appGlobals,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    name: 'cantstop/react',
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // react-hooks v7's `recommended` preset also enables the React Compiler
      // rules (set-state-in-effect, refs, immutability, ...). This app is not
      // compiled with React Compiler, so enable the classic hook rules only;
      // the compiler rules remain an optional follow-up.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    name: 'cantstop/node-configs',
    files: ['scripts/**/*.mjs', '*.config.{js,mjs,ts}', 'e2e/**/*.ts'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    name: 'cantstop/tests',
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    // Ambient module shims (e.g. src/types/culori.d.ts) legitimately model
    // untyped third-party APIs with `any`.
    name: 'cantstop/declaration-files',
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  prettier,
);
