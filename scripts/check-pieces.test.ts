import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const SCRIPT = join(import.meta.dirname, 'check-pieces.ts')

let root: string

const write = (file: string, content: unknown) => {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(content))
}

const check = () => {
  const { status, stdout, stderr } = spawnSync('bun', [SCRIPT], {
    cwd: root,
    encoding: 'utf8',
  })
  return { ok: status === 0, output: stdout + stderr }
}

const scripts = { typecheck: 'tsc', test: 'vitest run', build: 'vite build' }
const tsconfig = { extends: '../../tsconfig.base.json', include: ['src'] }

const writeReleases = (paths: string[]) => {
  write('release-please-config.json', {
    packages: Object.fromEntries(paths.map((path) => [path, {}])),
  })
  write(
    '.release-please-manifest.json',
    Object.fromEntries(paths.map((path) => [path, '0.0.0'])),
  )
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pieces-'))
  copyFileSync(
    join(ROOT, 'tsconfig.base.json'),
    join(root, 'tsconfig.base.json'),
  )
  write('plugins/pears/package.json', { name: 'pears', private: true, scripts })
  write('plugins/pears/tsconfig.json', tsconfig)
  write('plugins/pears/src/index.ts', 1)
  write('packages/juice/package.json', { name: 'juice', scripts })
  write('packages/juice/tsconfig.json', tsconfig)
  write('packages/juice/src/index.ts', 1)
  writeReleases(['plugins/pears', 'packages/juice'])
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

test('pieces that follow the rules are accepted', () => {
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a repository without pieces is accepted', () => {
  rmSync(join(root, 'plugins'), { recursive: true })
  rmSync(join(root, 'packages'), { recursive: true })
  writeReleases([])
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a private package needs no release', () => {
  write('packages/juice/package.json', {
    name: 'juice',
    private: true,
    scripts,
  })
  writeReleases(['plugins/pears'])
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a name that is not the folder is refused, because the tag has the name', () => {
  write('plugins/pears/package.json', { name: 'plums', private: true, scripts })
  expect(check().output).toContain('plugins/pears: its name must be "pears"')
})

test.each(['typecheck', 'test', 'build'])(
  'a plugin without the script "%s" is refused, because CI would skip it',
  (script) => {
    write('plugins/pears/package.json', {
      name: 'pears',
      private: true,
      scripts: { ...scripts, [script]: undefined },
    })
    const result = check()
    expect(result.ok).toBe(false)
    expect(result.output).toContain(
      `plugins/pears: it has no "${script}" script`,
    )
  },
)

test.each([
  { ...tsconfig, compilerOptions: { strict: false } },
  { ...tsconfig, compilerOptions: { strictNullChecks: false } },
  { compilerOptions: { strict: true }, include: ['src'] },
])('a tsconfig that is less strict than the base is refused: %j', (config) => {
  write('plugins/pears/tsconfig.json', config)
  const result = check()
  expect(result.ok).toBe(false)
  expect(result.output).toContain('plugins/pears: its tsconfig.json')
})

test.each(['plugins/pears', 'packages/juice'])(
  '%s is refused when release-please does not know it',
  (piece) => {
    writeReleases(
      ['plugins/pears', 'packages/juice'].filter((path) => path !== piece),
    )
    const result = check()
    expect(result.ok).toBe(false)
    expect(result.output).toContain(`${piece}: it is missing from`)
  },
)

test('a release of a piece that does not exist is refused', () => {
  writeReleases(['plugins/pears', 'packages/juice', 'plugins/gone'])
  expect(check().output).toContain('plugins/gone: it is in')
})
