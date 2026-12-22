import { defineConfig } from 'vitest/config'

// Only the repository's own scripts. Each piece runs its tests with its own config.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.ts'],
    // They start git, bun and the hooks, which are slow on a busy machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
