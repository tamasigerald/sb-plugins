/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { demoPlugins } from './src/build.ts'

export default defineConfig({
  input: ['index.html', 'plugin.html'],
  plugins: [demoPlugins()],
  test: {
    // The built plugins and page, in the Chrome that is installed, also in CI.
    // Two need no browser: licences.test.ts reads the plugins and builds them,
    // and look.test.ts compares the look of centra-hotspots with its demo mode.
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/built-page.ts'],
    expect: { poll: { timeout: 10_000 } },
    testTimeout: 60_000,
    hookTimeout: 30_000,
  },
})
