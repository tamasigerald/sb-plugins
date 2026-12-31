import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

// They choose the jobs of GitHub and join their results. Here everything runs.
const ONLY_ON_GITHUB = [
  'bun scripts/ci-pieces.ts "$BASE" >> "$GITHUB_OUTPUT"',
  'test "$PASSED" = true',
  // Here a browser is installed once, like Chrome: see CONTRIBUTING.md.
  'bunx playwright install webkit',
  // `bun run test` has it here.
  'bunx vitest run test/safari.browser.test.ts',
]

test.each([
  '.github/actions/setup/action.yml',
  '.github/workflows/ci.yml',
  '.github/workflows/commits.yml',
])('runs every command of %s', (file) => {
  const commands = [...read(file).matchAll(/\brun: (.+)/g)]
    .map(([, command = '']) => command)
    .filter((command) => !ONLY_ON_GITHUB.includes(command))
  // `bun run test` also runs what CI has in jobs of their own.
  const { scripts } = JSON.parse(read('package.json'))
  const script = read('scripts/ci-local.ts') + scripts.test

  expect(commands).not.toHaveLength(0)
  // The first line of a command of several lines, which this can't compare.
  expect(commands).not.toContain('|')
  expect(commands.filter((command) => !script.includes(command))).toEqual([])
})
