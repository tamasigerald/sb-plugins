import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

const SCRIPT = join(import.meta.dirname, 'plugin-size.ts')

let root: string

const write = (file: string, content: string | Buffer) => {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

const measure = () => {
  const { status, stdout, stderr } = spawnSync('bun', [SCRIPT], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_STEP_SUMMARY: join(root, 'summary.md') },
  })
  return { ok: status === 0, output: stdout + stderr }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'plugin-size-'))
  write('plugins/pears/field-plugin.config.json', '{"options":[]}')
  write('plugins/pears/dist/index.html', '<html></html>')
  write('plugins/pears/dist/index.js', 'a'.repeat(2_000_000))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

test('records the size of each plugin, for the summary of CI too', () => {
  write('packages/apples/package.json', '{}')
  const { ok, output } = measure()
  expect(ok).toBe(true)
  expect(output).toMatch(
    /\| plugins\/pears \| 2000\.0 kB \| \d\.\d kB \| 323\.0 kB \|/,
  )
  expect(output).not.toContain('apples')
  expect(output).toContain(readFileSync(join(root, 'summary.md'), 'utf8'))
})

test('refuses a plugin above the limit, and still records it', () => {
  // Random, so it can't be compressed.
  write('plugins/pears/dist/index.js', randomBytes(323_000))
  const { ok, output } = measure()
  expect(ok).toBe(false)
  expect(output).toContain('the limit is 323.0 kB')
  expect(readFileSync(join(root, 'summary.md'), 'utf8')).toContain('pears')
})

test('refuses a plugin of more than one file', () => {
  write('plugins/pears/dist/assets/roboto.woff2', 'font')
  const { ok, output } = measure()
  expect(ok).toBe(false)
  expect(output).toContain('roboto.woff2')
})

test('refuses a plugin whose one file is not JavaScript', () => {
  rmSync(join(root, 'plugins/pears/dist/index.js'))
  write('plugins/pears/dist/style.css', 'a{}')
  const { ok, output } = measure()
  expect(ok).toBe(false)
  expect(output).toContain('style.css')
})

test('refuses a plugin that is not built', () => {
  rmSync(join(root, 'plugins/pears/dist'), { recursive: true })
  expect(measure()).toMatchObject({ ok: false })
})

test('refuses a heavy plugin without a field-plugin.config.json, next to a good one', () => {
  write('plugins/plums/dist/index.js', randomBytes(323_000))
  const { ok, output } = measure()
  expect(ok).toBe(false)
  expect(output).toContain('plugins/plums: it is 323.')
  expect(output).not.toContain('plugins/pears: ')
})

test('measures a package that is compiled as a plugin', () => {
  write('packages/apples/field-plugin.config.json', '{"options":[]}')
  write('packages/apples/dist/index.js', randomBytes(323_000))
  const { ok, output } = measure()
  expect(ok).toBe(false)
  expect(output).toContain('packages/apples: it is 323.')
})

test('skips a file next to the plugins', () => {
  write('plugins/.DS_Store', '')
  expect(measure()).toMatchObject({ ok: true })
})

test('refuses to measure nothing', () => {
  rmSync(join(root, 'plugins'), { recursive: true })
  expect(measure()).toMatchObject({ ok: false })
})
