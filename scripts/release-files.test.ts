import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

const SCRIPT = join(import.meta.dirname, 'release-files.ts')

let root: string

const write = (file: string, content: unknown) => {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(
    path,
    typeof content === 'string' ? content : JSON.stringify(content),
  )
}

const collect = (piece: string) => {
  const { status, stdout, stderr } = spawnSync(
    'bun',
    [SCRIPT, piece, 'release'],
    { cwd: root, encoding: 'utf8' },
  )
  return { ok: status === 0, output: stdout + stderr }
}

const released = () => readdirSync(join(root, 'release')).sort()

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'release-files-'))
  write('package.json', {
    name: 'root',
    private: true,
    workspaces: {
      packages: ['packages/*', 'plugins/*'],
      catalog: { 'left-pad': '^1.3.0' },
    },
  })
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('a plugin', () => {
  beforeEach(() => {
    write('plugins/pears/package.json', { name: 'pears', private: true })
    write('plugins/pears/field-plugin.config.json', '{"options":[]}')
    write('plugins/pears/dist/index.html', '<html></html>')
    write('plugins/pears/dist/index.js', 'pears()')
  })

  test('gives its compiled file and its manifest', () => {
    expect(collect('plugins/pears').ok).toBe(true)
    expect(released()).toEqual(['field-plugin.config.json', 'index.js'])
    expect(readFileSync(join(root, 'release/index.js'), 'utf8')).toBe('pears()')
  })

  test('is refused when the build made more than one file', () => {
    write('plugins/pears/dist/chunk.js', 'more()')
    const result = collect('plugins/pears')
    expect(result.ok).toBe(false)
    expect(result.output).toContain('chunk.js')
  })

  test('is refused when what it built is not JavaScript', () => {
    rmSync(join(root, 'plugins/pears/dist/index.js'))
    write('plugins/pears/dist/index.css', 'a{}')
    expect(collect('plugins/pears').ok).toBe(false)
  })

  test('is refused when it is not built', () => {
    rmSync(join(root, 'plugins/pears/dist'), { recursive: true })
    expect(collect('plugins/pears').ok).toBe(false)
  })

  test('is refused without its manifest', () => {
    rmSync(join(root, 'plugins/pears/field-plugin.config.json'))
    expect(collect('plugins/pears').ok).toBe(false)
  })
})

describe('a package', () => {
  test('gives a file that has versions only', () => {
    write('packages/apples/package.json', { name: 'apples', version: '0.3.0' })
    write('packages/juice/package.json', {
      name: 'juice',
      version: '0.1.0',
      dependencies: { apples: 'workspace:^', 'left-pad': 'catalog:' },
      peerDependencies: { apples: 'workspace:*' },
      devDependencies: { 'left-pad': 'catalog:' },
    })

    expect(collect('packages/juice').ok).toBe(true)
    expect(released()).toEqual(['juice-0.1.0.tgz'])

    const { stdout } = spawnSync(
      'tar',
      ['-xzOf', 'release/juice-0.1.0.tgz', 'package/package.json'],
      { cwd: root, encoding: 'utf8' },
    )
    expect(JSON.parse(stdout)).toMatchObject({
      dependencies: { apples: '^0.3.0', 'left-pad': '^1.3.0' },
      peerDependencies: { apples: '0.3.0' },
      devDependencies: { 'left-pad': '^1.3.0' },
    })
    expect(stdout).not.toMatch(/workspace:|catalog:/)
  })

  test.each(['dependencies', 'peerDependencies', 'optionalDependencies'])(
    'is refused when one of its %s was never released',
    (field) => {
      write('packages/apples/package.json', {
        name: 'apples',
        version: '0.0.0',
      })
      write('packages/juice/package.json', {
        name: 'juice',
        version: '0.1.0',
        [field]: { apples: 'workspace:^' },
      })
      const result = collect('packages/juice')
      expect(result.ok).toBe(false)
      expect(result.output).toContain('apples was never released')
    },
  )

  test('may use an unreleased package that it does not ship', () => {
    write('packages/apples/package.json', { name: 'apples', version: '0.0.0' })
    write('packages/juice/package.json', {
      name: 'juice',
      version: '0.1.0',
      dependencies: { 'left-pad': 'catalog:' },
      devDependencies: { apples: 'workspace:^' },
    })
    expect(collect('packages/juice').ok).toBe(true)
  })

  test('is refused when it cannot be packed', () => {
    write('packages/juice/package.json', { name: 'juice' })
    const result = collect('packages/juice')
    expect(result.ok).toBe(false)
    expect(result.output).toContain('packages/juice could not be packed')
  })
})

test.each([
  'starters/proxy',
  '../elsewhere',
  'packages/../..',
  'packages/nothing',
  'packages/-x',
  'other/packages/x',
  '',
])('a path that is not a piece is refused: "%s"', (piece) => {
  write('starters/proxy/package.json', { name: 'proxy', version: '0.1.0' })
  write('packages/-x/package.json', { name: 'x', version: '0.1.0' })
  write('other/packages/x/package.json', { name: 'x', version: '0.1.0' })
  const result = collect(piece)
  expect(result.ok).toBe(false)
  expect(result.output).toContain('is not a plugin or a package')
})
