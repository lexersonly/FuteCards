import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  // Componentes do beUI são código de terceiros (MIT), mantidos como vieram.
  { ignores: ['artifacts', 'out', 'dist', 'node_modules', 'local-assets', 'test-results', '*.mjs', 'src/renderer/components/motion', 'src/renderer/lib/{sounds,hooks}', 'src/renderer/lib/{audio-context,dev-warn,ease,focusable,i18n,layers,merge-refs,presence-gate,scroll-lock,sound,touch}.*'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  hooks.configs.flat['recommended-latest'],
  {
    files: ['src/game/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['react*', 'electron', 'node:*', '**/renderer/**', '**/main/**'] }], 'no-restricted-globals': ['error', 'window', 'document', 'localStorage'] },
  },
)
