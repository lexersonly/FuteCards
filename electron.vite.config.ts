import path from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = import.meta.dirname

export default defineConfig({
  main: {
    // zod entra no bundle: o app empacotado não precisa de node_modules.
    build: { externalizeDeps: false, rollupOptions: { input: path.join(root, 'src/main/index.ts') } },
  },
  preload: {
    build: {
      externalizeDeps: false,
      // Preload com sandbox precisa ser CommonJS.
      rollupOptions: { input: path.join(root, 'src/preload/index.ts'), output: { format: 'cjs', entryFileNames: 'index.cjs' } },
    },
  },
  renderer: {
    root: path.join(root, 'src/renderer'),
    resolve: { alias: { '@': path.join(root, 'src/renderer') } },
    build: { minify: true, rollupOptions: { input: path.join(root, 'src/renderer/index.html') } },
    plugins: [react(), tailwindcss()],
  },
})
