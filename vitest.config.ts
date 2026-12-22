import { defineConfig } from 'vitest/config'

// Only the repository's own scripts. Each piece runs its tests with its own config.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.ts'],
    passWithNoTests: true,
  },
})
