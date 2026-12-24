import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const SCRIPT = join(import.meta.dirname, 'deploy.ts')
const TOKEN = 'invented-token-1234'
const CLI = 'node_modules/.bin/field-plugin'

/** What a program of the command was given. The invented ones write it down. */
type Call = {
  program: 'build' | 'storyblok' | 'cli'
  args: string[]
  env: Record<string, string>
  folder: string
  built?: string
}

// Git sets GIT_* when it runs a hook, and they would point to the real repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !name.startsWith('GIT_') && !name.startsWith('STORYBLOK_'),
  ),
)

let sandbox: string
let repo: string

const write = (file: string, content: string) => {
  const path = join(repo, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content, { mode: 0o755 })
}

const git = (cwd: string, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync('git', args, {
    cwd,
    env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null' },
    encoding: 'utf8',
  })
  if (status !== 0) throw new Error(stderr)
  return stdout.trim()
}

/** Code that writes down how its program was called. */
const recorder = (program: Call['program']) => `
const { appendFileSync, existsSync, readFileSync } = require('node:fs')
appendFileSync(${JSON.stringify(join(sandbox, 'calls'))}, JSON.stringify({
  program: '${program}',
  args: process.argv.slice(2),
  env: process.env,
  folder: process.cwd(),
  built: existsSync('dist/index.js') ? readFileSync('dist/index.js', 'utf8') : undefined,
}) + '\\n')
`

const buildThat = (does: string) =>
  write('plugins/pears/build.cjs', `${recorder('build')}\n${does}`)

const cliThat = (does: string) =>
  write(CLI, `#!/usr/bin/env node\n${recorder('cli')}\n${does}`)

/** Replaces the network of the command, so no test can call Storyblok. */
const storyblokThat = (answers: string) =>
  writeFileSync(
    join(sandbox, 'storyblok.cjs'),
    `const { appendFileSync } = require('node:fs')
globalThis.fetch = async (url, { headers }) => {
  appendFileSync(${JSON.stringify(join(sandbox, 'calls'))}, JSON.stringify({
    program: 'storyblok', args: [String(url)], env: headers, folder: '',
  }) + '\\n')
  const page = Number(new URL(url).searchParams.get('page'))
  ${answers}
}`,
  )

const storyblokWith = (...pages: string[][]) =>
  storyblokThat(
    `return Response.json({ field_types: (${JSON.stringify(pages)}[page - 1] ?? []).map((name, id) => ({ id, name })) })`,
  )

const settings = (values: Record<string, string>) =>
  write(
    '.env.storyblok',
    Object.entries(values)
      .map(([name, value]) => `${name}=${value}\n`)
      .join(''),
  )

const calls = (program?: Call['program']): Call[] => {
  const file = join(sandbox, 'calls')
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .filter((call) => !program || call.program === program)
}

const deploy = (
  args: string[],
  { answer = '', folder = repo, shell = {} } = {},
) => {
  const { status, stdout, stderr } = spawnSync(
    'bun',
    ['--preload', join(sandbox, 'storyblok.cjs'), SCRIPT, ...args],
    {
      cwd: folder,
      env: { ...env, ...shell },
      input: answer,
      encoding: 'utf8',
    },
  )
  return { ok: status === 0, output: stdout + stderr }
}

const publishedName = () =>
  calls('cli')[0]?.args.find((arg) => arg.startsWith('--name='))

beforeEach(() => {
  sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'deploy-')))
  repo = join(sandbox, 'repo')
  const remote = join(sandbox, 'remote.git')
  mkdirSync(repo)
  copyFileSync(join(ROOT, '.gitignore'), join(repo, '.gitignore'))
  write(
    'plugins/pears/package.json',
    '{ "name": "pears", "scripts": { "build": "node build.cjs" } }',
  )
  buildThat(`require('node:fs').mkdirSync('dist', { recursive: true })
require('node:fs').writeFileSync('dist/index.js', 'the pears of ' + process.cwd())`)
  git(sandbox, 'init', '--bare', '--initial-branch=main', remote)
  git(repo, 'init', '--initial-branch=main')
  git(repo, 'config', 'user.name', 'Test')
  git(repo, 'config', 'user.email', 'test@example.com')
  git(repo, 'remote', 'add', 'origin', remote)
  git(repo, 'add', '.')
  git(repo, 'commit', '-m', 'feat: grow pears')
  git(repo, 'push', 'origin', 'main')
  cliThat(`console.log('[SUCCESS] The field plugin is deployed successfully.')`)
  storyblokWith(['acme-plums'], ['acme-pears'])
  settings({
    STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN,
    STORYBLOK_PLUGIN_PREFIX: 'acme-',
  })
})

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true })
})

test('builds the plugin and publishes that build with the CLI', () => {
  const { ok, output } = deploy(['pears', '--yes'])
  expect(output).toContain('[SUCCESS]')
  expect(ok).toBe(true)
  expect(calls('cli')).toMatchObject([
    {
      args: [
        'deploy',
        '--skipPrompts',
        '--name=acme-pears',
        '--scope=my-plugins',
      ],
      folder: join(repo, 'plugins/pears'),
      built: `the pears of ${join(repo, 'plugins/pears')}`,
      env: { STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN },
    },
  ])
})

describe('the name', () => {
  test('is the one of the folder without a prefix', () => {
    settings({ STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN })
    deploy(['pears', '--yes'])
    expect(publishedName()).toBe('--name=pears')
  })

  test('is the one of --name, without the prefix', () => {
    deploy(['pears', '--yes', '--name', 'pears-test'])
    expect(publishedName()).toBe('--name=pears-test')
  })
})

describe('the place', () => {
  test.each([
    ['my-plugins', 'https://mapi.storyblok.com/v1/field_types/?page=1'],
    [
      'partner-portal',
      'https://mapi.storyblok.com/v1/partner_field_types/?page=1',
    ],
    ['organization', 'https://app.storyblok.com/v1/org_field_types/?page=1'],
  ])('is %s when the settings say so', (place, url) => {
    settings({
      STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN,
      STORYBLOK_PLUGIN_SCOPE: place,
    })
    expect(deploy(['pears', '--yes']).output).toContain(place)
    expect(calls('storyblok')[0]?.args).toEqual([url])
    expect(calls('cli')[0]?.args).toContain(`--scope=${place}`)
  })

  test('is my-plugins with the empty lines of the example', () => {
    settings({
      STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN,
      STORYBLOK_PLUGIN_PREFIX: '',
      STORYBLOK_PLUGIN_SCOPE: '',
    })
    deploy(['pears', '--yes'])
    expect(calls('cli')[0]?.args).toContain('--scope=my-plugins')
  })
})

describe('is refused before anything runs:', () => {
  test.each([
    ['no plugin', [], 'Say which plugin'],
    ['two plugins', ['pears', 'pears'], 'Say which plugin'],
    ['a plugin that does not exist', ['plums'], 'no plugin "plums"'],
    ['a path', ['../plugins/pears'], 'no plugin "../plugins/pears"'],
    ['the folder of the plugins', ['.'], 'no plugin "."'],
    ['a name with other characters', ['pears', '--name', 'My_Pears'], 'a-z'],
    ['an empty name', ['pears', '--name='], 'a-z'],
    ['a token as an argument', ['pears', `--token=${TOKEN}`], '--token'],
  ])('%s', (_, args, reason) => {
    const { ok, output } = deploy(['--yes', ...args])
    expect(ok).toBe(false)
    expect(output).toContain(reason)
    expect(output).not.toContain(TOKEN)
    expect(calls()).toEqual([])
  })

  test.each([
    ['a prefix with other characters', { STORYBLOK_PLUGIN_PREFIX: 'Acme_' }],
    ['a place that does not exist', { STORYBLOK_PLUGIN_SCOPE: 'everywhere' }],
    ['a token of two words', { STORYBLOK_PERSONAL_ACCESS_TOKEN: 'my token' }],
    ['no token', { STORYBLOK_PERSONAL_ACCESS_TOKEN: '' }],
  ])('%s', (_, wrong) => {
    settings({ STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN, ...wrong })
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain(Object.keys(wrong)[0])
    expect(output).toContain(join(repo, '.env.storyblok'))
    // A setting in the wrong line could be the token.
    expect(output).not.toMatch(/Acme_|everywhere|my token/)
    expect(calls()).toEqual([])
  })

  test('a folder without git', () => {
    rmSync(join(repo, '.git'), { recursive: true })
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain('needs the git repository')
    expect(calls()).toEqual([])
  })

  test('no file, also with a token in the shell', () => {
    rmSync(join(repo, '.env.storyblok'))
    const { ok, output } = deploy(['pears', '--yes'], {
      shell: { STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN },
    })
    expect(ok).toBe(false)
    expect(output).toContain(join(repo, '.env.storyblok'))
    expect(output).toContain('.env.storyblok.example')
    expect(output).toContain('https://app.storyblok.com/#/me/account?tab=token')
    expect(calls()).toEqual([])
  })
})

describe('on an up-to-date main without changes', () => {
  test('it shows what it is about to do, and asks once', () => {
    const { ok, output } = deploy(['pears'], { answer: 'y\n' })
    expect(ok).toBe(true)
    expect(output).toContain('acme-pears')
    expect(output).toContain('my-plugins')
    expect(output).toContain('updates the plugin')
    expect(output).toMatch(/Branch +main\n/)
    expect(output).toContain(git(repo, 'log', '-1', '--format=%h %s'))
    expect(output).toMatch(/Changes +none\n/)
    expect(output.match(/\[y\/N\]/g)).toHaveLength(1)
    expect(output).not.toContain('up-to-date')
    expect(calls('cli')).toHaveLength(1)
  })

  test('it says that it creates a plugin when no page has its name', () => {
    storyblokWith(['acme-plums'], ['pears'])
    expect(deploy(['pears'], { answer: 'y\n' }).output).toContain(
      'creates a new plugin',
    )
    // The third page is the first empty one.
    expect(calls('storyblok')).toHaveLength(3)
  })

  test('it looks for the name in 100 pages at most, as the CLI does', () => {
    storyblokThat(`if (page > 100) throw new Error('one page too many')
  return Response.json({ field_types: [{ id: page, name: 'acme-plums' }] })`)
    const { ok, output } = deploy(['pears'], { answer: 'y\n' })
    expect(ok).toBe(true)
    expect(output).toContain('creates a new plugin')
    expect(calls('storyblok')).toHaveLength(100)
  })

  test.each(['n\n', '\n', 'yellow\n', ''])(
    'it publishes nothing when the answer is %j',
    (answer) => {
      const { ok, output } = deploy(['pears'], { answer })
      expect(ok).toBe(false)
      expect(output).toContain('Nothing was published')
      expect(calls('cli')).toEqual([])
    },
  )
})

describe.each([
  [
    'on another branch',
    'the branch "feat/1-pears"',
    () => git(repo, 'switch', '-c', 'feat/1-pears'),
  ],
  [
    'without a branch',
    'no branch',
    () => git(repo, 'switch', '--detach', 'main'),
  ],
  [
    'with a changed file',
    'uncommitted changes',
    () => appendFileSync(join(repo, 'plugins/pears/package.json'), '\n'),
  ],
  [
    'with a new file',
    'uncommitted changes',
    () => write('plugins/pears/new.ts', ''),
  ],
  [
    "when git can't say whether something changed",
    'uncommitted changes',
    () => writeFileSync(join(repo, '.git/index'), 'broken'),
  ],
  [
    'on an old main, which git does not know yet',
    'not the last one of main on GitHub',
    () => {
      const other = join(sandbox, 'other')
      git(sandbox, 'clone', join(sandbox, 'remote.git'), other)
      git(other, 'config', 'user.name', 'Test')
      git(other, 'config', 'user.email', 'test@example.com')
      git(other, 'commit', '--allow-empty', '-m', 'feat: grow more pears')
      git(other, 'push', 'origin', 'main')
    },
  ],
  [
    'on a main with a commit that is not on GitHub',
    'not the last one of main on GitHub',
    () => git(repo, 'commit', '--allow-empty', '-m', 'feat: grow more pears'),
  ],
  [
    "when GitHub can't be reached",
    "GitHub couldn't be asked",
    () => git(repo, 'remote', 'set-url', 'origin', join(sandbox, 'gone.git')),
  ],
])('%s', (_, reason, prepare) => {
  beforeEach(() => {
    prepare()
  })

  test('the question says so first', () => {
    const { ok, output } = deploy(['pears'], { answer: 'y\n' })
    expect(ok).toBe(true)
    const question = output.split('\n').find((line) => line.includes('[y/N]'))
    expect(question).toMatch(/^This isn't an up-to-date main without changes/)
    expect(question).toContain(reason)
    expect(output).toMatch(
      reason === 'uncommitted changes' ? /Changes +some/ : /Changes +none\n/,
    )
    expect(calls('cli')).toHaveLength(1)
  })

  test('--yes is refused', () => {
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain(reason)
    expect(output).toContain('Nothing was published')
    expect(calls('storyblok')).toEqual([])
    expect(calls('cli')).toEqual([])
  })
})

describe('--yes with --name, on another branch', () => {
  beforeEach(() => {
    git(repo, 'switch', '-c', 'feat/1-pears')
  })

  test('publishes a test version, and still says what it is', () => {
    const { ok, output } = deploy(['pears', '--yes', '--name', 'pears-test'])
    expect(ok).toBe(true)
    expect(output).toContain('the branch "feat/1-pears"')
    expect(publishedName()).toBe('--name=pears-test')
  })

  test("is refused when it is the plugin's own name", () => {
    const { ok } = deploy(['pears', '--yes', '--name', 'acme-pears'])
    expect(ok).toBe(false)
    expect(calls('cli')).toEqual([])
  })
})

test('a worktree is published with the settings of the main checkout', () => {
  const worktree = join(sandbox, 'worktree')
  git(repo, 'worktree', 'add', '-b', 'feat/2-plums', worktree)
  mkdirSync(join(worktree, dirname(CLI)), { recursive: true })
  copyFileSync(join(repo, CLI), join(worktree, CLI))
  const { ok, output } = deploy(['pears'], { answer: 'y\n', folder: worktree })
  expect(ok).toBe(true)
  expect(output).toContain('feat/2-plums')
  expect(calls('cli')).toMatchObject([
    {
      folder: join(worktree, 'plugins/pears'),
      built: `the pears of ${join(worktree, 'plugins/pears')}`,
      env: { STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN },
    },
  ])
})

describe('when something fails, the command fails and says what was published:', () => {
  test('nothing, when the build fails', () => {
    buildThat('process.exit(3)')
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain('The build failed. Nothing was published')
    expect(calls('storyblok')).toEqual([])
    expect(calls('cli')).toEqual([])
  })

  test.each([
    [
      'refuses the token',
      `return Response.json({ error: 'Unauthorized' }, { status: 401 })`,
      'refused the token',
    ],
    [
      'forbids the place',
      `return Response.json({ error: 'Forbidden' }, { status: 403 })`,
      'refused the token',
    ],
    [
      'fails with a list',
      `return Response.json({ field_types: [] }, { status: 500 })`,
      "didn't give the list of plugins (500)",
    ],
    [
      "can't be reached",
      `throw new Error('no network for ' + headers.Authorization)`,
      "couldn't be reached",
    ],
    ['answers something else', `return new Response('<html>')`, 'Storyblok'],
  ])('nothing, when Storyblok %s', (_, answers, reason) => {
    storyblokThat(answers)
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain(reason)
    expect(output).toContain('Nothing was published')
    expect(output).not.toContain(TOKEN)
    expect(calls('cli')).toEqual([])
  })

  test('nothing, when another account has the name', () => {
    // What version 1.5.6 of the CLI prints and does then.
    cliThat(`throw new Error('DUPLICATED_NAME')`)
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain('is taken')
    expect(output).toContain('Nothing was published')
  })

  test('the plugin, when the CLI only mentions that error', () => {
    cliThat(`console.log('DUPLICATED_NAME')`)
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(true)
    expect(output).not.toContain('Nothing was published')
  })

  test('nothing, when the CLI is not installed', () => {
    rmSync(join(repo, CLI))
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain('Nothing was published')
  })

  test("it isn't known, when the CLI fails in another way", () => {
    cliThat(`console.log('[ERROR]\\n  > status: 500'); process.exit(1)`)
    const { ok, output } = deploy(['pears', '--yes'])
    expect(ok).toBe(false)
    expect(output).toContain('status: 500')
    expect(output).toContain('may have been published')
    expect(output).not.toContain('Nothing was published')
  })
})

describe('the token', () => {
  test('is in no output and no argument, also when the CLI fails and prints it', () => {
    cliThat(`
const token = process.env.STORYBLOK_PERSONAL_ACCESS_TOKEN
console.log('out ' + token)
console.error('err ' + token)
process.exit(1)`)
    const { output } = deploy(['pears', '--yes'])
    expect(output).toContain('out ***')
    expect(output).toContain('err ***')
    expect(output).not.toContain(TOKEN)
    expect(calls().map(({ program }) => program)).toContain('cli')
    expect(JSON.stringify(calls().map(({ args }) => args))).not.toContain(TOKEN)
  })

  test('and the other settings never reach the build, wherever they are', () => {
    write(
      'plugins/pears/.env.local',
      `STORYBLOK_PERSONAL_ACCESS_TOKEN=${TOKEN}`,
    )
    deploy(['pears', '--yes'], {
      shell: {
        STORYBLOK_PERSONAL_ACCESS_TOKEN: TOKEN,
        STORYBLOK_PLUGIN_PREFIX: 'acme-',
      },
    })
    const [build] = calls('build')
    expect(JSON.stringify(build)).not.toContain(TOKEN)
    expect(Object.keys(build?.env ?? {}).join()).not.toContain('STORYBLOK')
  })

  test('is the only setting that the CLI gets', () => {
    deploy(['pears', '--yes'], { shell: { CENTRA_TOKEN: 'invented' } })
    const names = Object.keys(calls('cli')[0]?.env ?? {})
    // macOS adds one of its own to every program.
    expect(names.filter((name) => !name.startsWith('__CF_')).sort()).toEqual([
      'HOME',
      'PATH',
      'STORYBLOK_PERSONAL_ACCESS_TOKEN',
    ])
  })
})
