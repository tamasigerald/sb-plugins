import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const HOOK_FILES = [
  '.gitignore',
  'biome.json',
  'commitlint.config.ts',
  'lefthook.yml',
  'package.json',
  'scripts/check-branch-name.ts',
]

// Git sets GIT_* when it runs a hook, and they would point to the real repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !name.startsWith('GIT_') && !name.startsWith('LEFTHOOK'),
  ),
)

let sandbox: string
let repo: string

const run = (command: string, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(command, args, {
    cwd: repo,
    env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null' },
    encoding: 'utf8',
  })
  return { ok: status === 0, output: stdout + stderr }
}

const mustRun = (command: string, ...args: string[]) => {
  const result = run(command, ...args)
  if (!result.ok) throw new Error(result.output)
  return result
}

const stage = (file: string, content: string) => {
  writeFileSync(join(repo, file), content)
  mustRun('git', 'add', file)
}

const commit = (message: string) => run('git', 'commit', '-m', message)

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'hooks-'))
  repo = join(sandbox, 'repo')
  const remote = join(sandbox, 'remote.git')
  mkdirSync(repo)
  mustRun('git', 'init', '--bare', remote)
  mustRun('git', 'init', '--initial-branch=main')
  mustRun('git', 'config', 'user.name', 'Test')
  mustRun('git', 'config', 'user.email', 'test@example.com')
  mustRun('git', 'remote', 'add', 'origin', remote)

  for (const file of HOOK_FILES) {
    mkdirSync(dirname(join(repo, file)), { recursive: true })
    copyFileSync(join(ROOT, file), join(repo, file))
    mustRun('git', 'add', file)
  }
  symlinkSync(join(ROOT, 'node_modules'), join(repo, 'node_modules'))
  mustRun('git', 'commit', '-m', 'chore: first commit')
  mustRun('git', 'push', 'origin', 'main')
  mustRun('node_modules/.bin/lefthook', 'install')
})

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true })
})

describe('the message of a commit', () => {
  test('is refused when it is not a conventional commit', () => {
    stage('notes.txt', 'a')
    const result = commit('added some stuff')
    expect(result.ok).toBe(false)
    expect(result.output).toContain('type-empty')
  })

  test('is accepted when it is one', () => {
    stage('notes.txt', 'a')
    expect(commit('feat: add notes (#1)').ok).toBe(true)
  })
})

describe('the files of a commit', () => {
  test('are formatted before they are committed', () => {
    stage('notes.ts', 'export const a = "b";')
    expect(commit('feat: add notes (#1)').ok).toBe(true)
    expect(run('git', 'show', 'HEAD:notes.ts').output).toBe(
      "export const a = 'b'\n",
    )
  })

  test('are refused when Biome finds an error that it cannot fix', () => {
    stage('notes.ts', 'const unused = 1\nexport const a = 2\n')
    const result = commit('feat: add notes (#1)')
    expect(result.ok).toBe(false)
    expect(result.output).toContain('noUnusedVariables')
  })
})

describe('the name of a branch', () => {
  const branchWithCommit = (name: string) => {
    mustRun('git', 'switch', '-c', name)
    stage('notes.txt', name)
    mustRun('git', 'commit', '-m', 'feat: add notes (#1)')
  }

  test('is refused on the first push when it is wrong', () => {
    branchWithCommit('my-stuff')
    const result = run('git', 'push', 'origin', 'my-stuff')
    expect(result.ok).toBe(false)
    expect(result.output).toContain('"my-stuff"')
    expect(run('git', 'ls-remote', 'origin', 'my-stuff').output).toBe('')
  })

  test('is refused also when the branch has no commit of its own', () => {
    mustRun('git', 'switch', '-c', 'my-stuff')
    expect(run('git', 'push', 'origin', 'my-stuff').ok).toBe(false)
  })

  test.each(['feat/9-bundles-field', 'chore/update-readme', 'fix/9-404-page'])(
    'is accepted when it is %s',
    (name) => {
      branchWithCommit(name)
      expect(run('git', 'push', 'origin', name).ok).toBe(true)
    },
  )

  test.each([
    'feature/9-bundles-field',
    'feat/9',
    'feat/9_bundles_field',
    'feat/Bundles-Field',
    'feat/9-bundles-field/more',
    'feat/bundles--field',
  ])('is refused when it is %s', (name) => {
    branchWithCommit(name)
    expect(run('git', 'push', 'origin', name).ok).toBe(false)
  })

  test('is not checked again once the branch is on the remote', () => {
    branchWithCommit('my-stuff')
    mustRun('git', 'push', '--no-verify', 'origin', 'my-stuff')
    stage('notes.txt', 'more')
    mustRun('git', 'commit', '-m', 'feat: add more notes (#1)')
    expect(run('git', 'push', 'origin', 'my-stuff').ok).toBe(true)
    expect(run('git', 'push', 'origin', '--delete', 'my-stuff').ok).toBe(true)
  })

  test('is not checked when a branch that is already gone is deleted', () => {
    const result = run('git', 'push', 'origin', ':refs/heads/my-stuff')
    expect(result.output).not.toContain('is not a valid branch name')
  })

  test('is the one on the remote, whatever the local one is', () => {
    branchWithCommit('feat/9-bundles-field')
    expect(run('git', 'push', 'origin', 'HEAD:my-stuff').ok).toBe(false)
  })

  test('is not asked of main', () => {
    const empty = join(sandbox, 'empty.git')
    mustRun('git', 'init', '--bare', empty)
    expect(run('git', 'push', empty, 'main').ok).toBe(true)
  })

  test('is not asked of a tag', () => {
    mustRun('git', 'tag', 'v1')
    expect(run('git', 'push', 'origin', 'v1').ok).toBe(true)
  })
})
