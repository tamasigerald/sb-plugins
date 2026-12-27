import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build } from 'vite'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { licences } from './licences.ts'

let root: string

const write = (file: string, content: string) => {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

/** A plugin that includes the package `pears`. */
const pears = (license: string | undefined, text?: string) => {
  write('index.js', `import { pear } from 'pears'\nconsole.log(pear)\n`)
  write(
    'node_modules/pears/package.json',
    JSON.stringify({
      name: 'pears',
      version: '1.2.3',
      main: 'index.js',
      license,
    }),
  )
  write('node_modules/pears/index.js', `export const pear = 'a pear'\n`)
  if (text) write('node_modules/pears/LICENSE', text)
}

const compile = async () => {
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [licences()],
    build: {
      rolldownOptions: {
        input: join(root, 'index.js'),
        output: { entryFileNames: '[name].js' },
      },
    },
  })
  return readFileSync(join(root, 'dist/index.js'), 'utf8')
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'licences-')))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

test('the compiled file has the licence of a package, and is still the only one', async () => {
  pears('MIT', 'MIT License\n\nCopyright (c) 2026 Pears')
  const file = await compile()
  expect(file).toContain(
    'pears 1.2.3 (MIT)\n\nMIT License\n\nCopyright (c) 2026 Pears\n',
  )
  expect(file).toContain('a pear')
  expect(readdirSync(join(root, 'dist'), { recursive: true })).toEqual([
    'index.js',
  ])
})

test('a licence can’t end the comment that it is in', async () => {
  pears('MIT', 'MIT License */ globalThis.escaped = true /*')
  const file = await compile()
  const code = file.slice(file.indexOf('*/') + 2)
  expect(file).toContain('globalThis.escaped = true')
  expect(code).toContain('a pear')
  expect(code).not.toContain('escaped')
})

test('the build stops with a package that has no licence text', async () => {
  pears('MIT')
  await expect(compile()).rejects.toThrow('pears 1.2.3 has no licence text')
})

test.each([
  ['GPL-3.0-only', 'the licence GPL-3.0-only'],
  ['MIT OR GPL-3.0-only', 'the licence MIT OR GPL-3.0-only'],
  [undefined, 'no licence in its package.json'],
])(
  'the build stops with a licence that isn’t accepted: %s',
  async (license, problem) => {
    pears(license, 'Some licence')
    await expect(compile()).rejects.toThrow(`pears 1.2.3 has ${problem}`)
  },
)
