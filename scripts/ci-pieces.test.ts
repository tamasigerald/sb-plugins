import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

const SCRIPT = join(import.meta.dirname, 'ci-pieces.ts')
const EVERY_PIECE = 'list=["packages/juice","plugins/pears"]\n'
const NO_PIECE = 'list=[]\n'

// Git sets GIT_* when it runs a hook, and they would point to the real repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
)

let repo: string

const run = (command: string, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(command, args, {
    cwd: repo,
    env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null' },
    encoding: 'utf8',
  })
  return { ok: status === 0, output: stdout, error: stderr }
}

const write = (file: string, content = 'new') => {
  const path = join(repo, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

const commit = () => {
  run('git', 'add', '--all')
  const { ok, error } = run(
    'git',
    ...['-c', 'user.name=Test', '-c', 'user.email=test@example.com'],
    ...['commit', '--quiet', '--allow-empty', '--message', 'test'],
  )
  if (!ok) throw new Error(error)
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'ci-pieces-'))
  run('git', 'init', '--quiet')
  write('packages/juice/package.json', '{}')
  write('packages/juice/src/index.ts', 'export const juice = 1')
  write('plugins/pears/package.json', '{}')
  write('plugins/no-piece/notes.txt')
  commit()
})

afterEach(() => rmSync(repo, { recursive: true, force: true }))

test('tests every piece when there is nothing to compare with', () => {
  expect(run('bun', SCRIPT).output).toBe(EVERY_PIECE)
  expect(run('bun', SCRIPT, '').output).toBe(EVERY_PIECE)
})

test('tests no piece when only documentation changes', () => {
  const files = ['AGENTS.md', 'CONTRIBUTING.md', 'README.md', 'docs/adr/1.md']
  for (const file of files) write(file)
  commit()
  expect(run('bun', SCRIPT, 'HEAD^1').output).toBe(NO_PIECE)
})

test.each([
  'plugins/pears/README.md',
  'packages/juice/docs/field.png',
  '.github/workflows/ci.yml',
  'package.json',
  'LICENSE',
  'docs.ts',
])('tests every piece when %s changes too', (file) => {
  write('AGENTS.md')
  write(file)
  commit()
  expect(run('bun', SCRIPT, 'HEAD^1').output).toBe(EVERY_PIECE)
})

test('tests every piece when code is moved to the documentation', () => {
  mkdirSync(join(repo, 'docs'))
  renameSync(
    join(repo, 'packages/juice/src/index.ts'),
    join(repo, 'docs/index.ts'),
  )
  commit()
  expect(run('bun', SCRIPT, 'HEAD^1').output).toBe(EVERY_PIECE)
})

test('tests every piece when nothing changes', () => {
  commit()
  expect(run('bun', SCRIPT, 'HEAD^1').output).toBe(EVERY_PIECE)
})

test('fails when it can not compare', () => {
  const { ok, output } = run('bun', SCRIPT, 'HEAD^9')
  expect(ok).toBe(false)
  expect(output).toBe('')
})
