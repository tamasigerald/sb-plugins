// Builds the plugins and the page as a deployment does, and serves the result.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { preview } from 'vite'
import type { TestProject } from 'vitest/node'

const PAGE = join(import.meta.dirname, '..')

export default async function setup({ provide }: TestProject) {
  // Vitest's own would build React for development.
  const { NODE_ENV: _, ...env } = process.env
  const { status, stdout, stderr } = spawnSync('bun', ['run', 'build:all'], {
    cwd: PAGE,
    // As on Vercel, which says so when it builds the page.
    env: { ...env, VERCEL: '1' },
    encoding: 'utf8',
  })
  if (status !== 0) throw new Error(`The build failed:\n${stdout}${stderr}`)
  const server = await preview({ root: PAGE, preview: { port: 0 } })
  provide('url', server.resolvedUrls?.local[0] ?? '')
  return () => server.close()
}

declare module 'vitest' {
  export interface ProvidedContext {
    url: string
  }
}
