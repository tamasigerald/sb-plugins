import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

test.each([
  '.github/actions/setup/action.yml',
  '.github/workflows/ci.yml',
  '.github/workflows/commits.yml',
])('runs every command of %s', (file) => {
  const commands = [...read(file).matchAll(/\brun: (.+)/g)].map(
    ([, command]) => command,
  )
  const script = read('scripts/ci-local.ts')

  expect(commands).not.toHaveLength(0)
  // The first line of a command of several lines, which this can't compare.
  expect(commands).not.toContain('|')
  expect(commands.filter((command) => !script.includes(command ?? ''))).toEqual(
    [],
  )
})
