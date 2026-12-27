// What stores copy from the README is what the tests and `check:qa` run.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const FOLDER = join(import.meta.dirname, '..')
const readme = readFileSync(join(FOLDER, 'README.md'), 'utf8')

it.each(readdirSync(join(FOLDER, 'store')))('the README has %s', (file) => {
  const language = file.split('.').at(-1)
  const code = readFileSync(join(FOLDER, 'store', file), 'utf8')
  expect(readme).toContain(`\`\`\`${language}\n${code}\`\`\`\n`)
})
