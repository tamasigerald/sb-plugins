import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Tests read the client's source, as TypeScript does.
  resolve: { tsconfigPaths: true },
})
