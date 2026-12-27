/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { demoPlugins } from './src/build.ts'

export default defineConfig({
  input: ['index.html', 'plugin.html'],
  plugins: [demoPlugins()],
  test: {
    // The built page, in the Chrome that is installed, also in CI.
    include: ['test/**/*.browser.test.ts'],
    globalSetup: ['./test/built-page.ts'],
    expect: { poll: { timeout: 10_000 } },
    testTimeout: 60_000,
    hookTimeout: 30_000,
  },
})
