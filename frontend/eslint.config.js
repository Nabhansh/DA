import js from '@eslint/js'
import globals from 'globals'
import reactPlugin from 'eslint-plugin-react'
import reactHooksPlugin from 'eslint-plugin-react-hooks'
import typescriptEslint from 'typescript-eslint'

const react = {
  plugins: { react: reactPlugin },
  rules: reactPlugin.configs.recommended.rules,
  settings: { react: { version: '18.3' } },
}

const reactJsxRuntime = {
  plugins: { react: reactPlugin },
  rules: reactPlugin.configs['jsx-runtime'].rules,
}

const reactHooks = {
  plugins: { 'react-hooks': reactHooksPlugin },
  rules: reactHooksPlugin.configs.recommended.rules,
}

export default typescriptEslint.config(
  { ignores: ['dist/', 'node_modules/', '*.config.*'] },
  {
    extends: [
      js.configs.recommended,
      ...typescriptEslint.configs.recommended,
      ...typescriptEslint.configs.stylistic,
    ],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: {
      react: {
        version: '18.3',
      },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    rules: {
      ...reactHooksPlugin.configs.recommended.rules,
      'react/jsx-no-target-blank': 'off',
      'react/prop-types': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
)
