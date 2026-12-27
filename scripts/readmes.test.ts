import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')

test.each([
  '.',
  ...readdirSync(join(ROOT, 'plugins')).map((name) => `plugins/${name}`),
  'packages/sb-centra-client',
  'packages/sb-centra-proxy',
  ...readdirSync(join(ROOT, 'starters')).map((name) => `starters/${name}`),
])(
  'the README of %s says at its top that the project is independent',
  (piece) => {
    const readme = readFileSync(join(ROOT, piece, 'README.md'), 'utf8')
    const [top] = readme.split('\n## ')
    expect(top).toContain(
      '\nAn independent project, not affiliated with or endorsed by Storyblok or Centra.\n',
    )
  },
)
