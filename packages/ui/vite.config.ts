/// <reference types="vitest/config" />
import { plugins as storyblok } from '@storyblok/field-plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import cssInjectedByJs from 'vite-plugin-css-injected-by-js'

// This package has no build of its own: each plugin compiles what it uses. This
// is the demo, compiled as a field plugin: one JavaScript file, font included.
export default defineConfig({
  plugins: [react(), tailwindcss(), cssInjectedByJs(), ...storyblok],
  build: {
    assetsInlineLimit: () => true,
    rollupOptions: {
      output: {
        format: 'commonjs',
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]',
      },
    },
  },
  server: { port: 8080, host: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./demo/test/setup.ts'],
  },
})
