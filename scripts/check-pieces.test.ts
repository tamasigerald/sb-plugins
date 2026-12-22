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
const repository = {
  type: 'git',
  url: 'git+https://github.com/tamasigerald/sb-plugins.git',
  directory: 'packages/juice',
}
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
  write('packages/juice/package.json', { name: 'juice', scripts, repository })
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

test('a folder without a package.json is not a piece', () => {
  mkdirSync(join(root, 'plugins/old/node_modules'), { recursive: true })
  expect(check()).toEqual({ ok: true, output: '' })
})

test('the URL of a repository may leave out what git adds to it', () => {
  write('packages/juice/package.json', {
    name: 'juice',
    scripts,
    repository: {
      ...repository,
      url: 'https://github.com/tamasigerald/sb-plugins',
    },
  })
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a package without a build is accepted', () => {
  write('packages/juice/package.json', {
    name: 'juice',
    scripts: { ...scripts, build: undefined },
    repository,
  })
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a plugin needs no repository, private or not', () => {
  write('plugins/pears/package.json', { name: 'pears', scripts })
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a tsconfig may change what does not make it less strict', () => {
  write('plugins/pears/tsconfig.json', {
    ...tsconfig,
    compilerOptions: { strictNullChecks: true, skipLibCheck: false },
  })
  expect(check()).toEqual({ ok: true, output: '' })
})

test('a piece without a tsconfig is refused', () => {
  rmSync(join(root, 'plugins/pears/tsconfig.json'))
  expect(check().output).toContain('plugins/pears: its tsconfig.json')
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

test('a name that release-files.ts would refuse is refused here first', () => {
  write('plugins/Plums_x/package.json', {
    name: 'Plums_x',
    private: true,
    scripts,
  })
  write('plugins/Plums_x/tsconfig.json', tsconfig)
  write('plugins/Plums_x/src/index.ts', 1)
  writeReleases(['plugins/pears', 'packages/juice', 'plugins/Plums_x'])
  const result = check()
  expect(result.ok).toBe(false)
  expect(result.output).toContain('plugins/Plums_x: its folder')
})

test.each([
  undefined,
  { ...repository, directory: 'packages/other' },
  {
    ...repository,
    url: 'git+https://github.com/tamasigerald/sb-plugins-old.git',
  },
  { ...repository, url: 'https://notgithub.com/tamasigerald/sb-plugins' },
  {
    ...repository,
    url: 'https://example.com/https://github.com/tamasigerald/sb-plugins',
  },
])('an npm package is refused when its repository is %j', (wrong) => {
  write('packages/juice/package.json', {
    name: 'juice',
    scripts,
    repository: wrong,
  })
  const result = check()
  expect(result.ok).toBe(false)
  expect(result.output).toContain('packages/juice: its "repository"')
})

test('a private package is refused when it would be released', () => {
  write('packages/juice/package.json', {
    name: 'juice',
    private: true,
    scripts,
  })
  const result = check()
  expect(result.ok).toBe(false)
  expect(result.output).toContain('packages/juice: it is private')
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
  { ...tsconfig, compilerOptions: { noImplicitAny: false } },
  { ...tsconfig, compilerOptions: { noImplicitThis: false } },
  { ...tsconfig, compilerOptions: { alwaysStrict: false } },
  { ...tsconfig, compilerOptions: { useUnknownInCatchVariables: false } },
  { ...tsconfig, compilerOptions: { noFallthroughCasesInSwitch: false } },
  { ...tsconfig, compilerOptions: { noUncheckedIndexedAccess: false } },
  { ...tsconfig, compilerOptions: { noImplicitOverride: false } },
  { compilerOptions: { strict: true }, include: ['src'] },
  {
    compilerOptions: { strict: true, noUncheckedIndexedAccess: true },
    include: ['src'],
  },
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

test.each(['release-please-config.json', '.release-please-manifest.json'])(
  'a piece that is missing only from %s is refused',
  (file) => {
    write(
      file,
      file.startsWith('.')
        ? { 'plugins/pears': '0.0.0' }
        : { packages: { 'plugins/pears': {} } },
    )
    const result = check()
    expect(result.ok).toBe(false)
    expect(result.output).toContain(
      `packages/juice: it is missing from ${file}`,
    )
  },
)

test('a release of a piece that does not exist is refused', () => {
  writeReleases(['plugins/pears', 'packages/juice', 'plugins/gone'])
  expect(check().output).toContain('plugins/gone: it is in')
})
