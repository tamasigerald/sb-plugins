/// <reference types="vitest/config" />
import { plugins as storyblok } from '@storyblok/field-plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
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
    globals: true,
    projects: [
      { test: { name: 'build', include: ['licences.test.ts'] } },
      {
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: ['demo/test/**/*.test.{ts,tsx}'],
          exclude: ['**/*.browser.test.tsx'],
          setupFiles: ['./demo/test/setup.ts'],
        },
      },
      {
        // What needs a real browser: dragging, touching, the colours that are
        // seen, and the locks between two fields.
        // Found before the tests start, because finding one later restarts them.
        optimizeDeps: {
          entries: ['demo/src/main.tsx', 'demo/test/*.browser.test.tsx'],
          include: ['axe-core', 'vitest-browser-react'],
        },
        test: {
          name: 'browser',
          include: ['demo/test/**/*.browser.test.tsx'],
          browser: {
            enabled: true,
            headless: true,
            // The Chrome that is installed, also in CI, so nothing is downloaded.
            provider: playwright({ launchOptions: { channel: 'chrome' } }),
            instances: [{ browser: 'chromium' }],
            screenshotFailures: false,
          },
        },
      },
    ],
  },
})
