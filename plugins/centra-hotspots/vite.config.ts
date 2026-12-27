/// <reference types="vitest/config" />
import { plugins as storyblok } from '@storyblok/field-plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { licences } from 'ui/licences'
import { defineConfig } from 'vite'
import cssInjectedByJs from 'vite-plugin-css-injected-by-js'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cssInjectedByJs(),
    ...storyblok,
    licences(),
  ],
  // The tests run the real proxy, from its source.
  resolve: { tsconfigPaths: true },
  build: {
    // Storyblok takes one file, so the font is inside it.
    assetsInlineLimit: () => true,
    rolldownOptions: {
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
      {
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          // As in the browser: the longest ones take over 5 s in CI.
          testTimeout: 15_000,
          include: ['test/**/*.test.{ts,tsx}'],
          exclude: ['**/*.browser.test.tsx'],
          setupFiles: ['./test/setup.ts'],
        },
      },
      {
        // Found before the tests start, because finding one later restarts them.
        optimizeDeps: {
          entries: ['src/main.tsx', 'test/*.browser.test.tsx'],
          include: ['axe-core', 'vitest-browser-react'],
        },
        test: {
          name: 'browser',
          include: ['test/**/*.browser.test.tsx'],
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
