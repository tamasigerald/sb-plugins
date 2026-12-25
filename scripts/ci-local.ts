// Runs on this computer what the CI and Commits workflows run on a pull request,
// for when GitHub can't start them. Like them, it checks the last commit merged
// with `main`, in a clean copy: a file that isn't committed can't make it pass.
// Usage: bun run ci:local
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

// Written as in .github/workflows, and ci-local.test.ts compares them.
const INSTALL = 'bun ci'
const TITLE = String.raw`printf '%s\n' "$TITLE" | bunx commitlint --verbose`
const COMMITS = 'bunx commitlint --from "$BASE" --to "$HEAD" --verbose'
const TOGETHER = [
  'bun run lint:workspace',
  'bunx biome ci',
  'bun run typecheck',
  'bun run audit',
]
// The tests open Chrome and measure time, so nothing else runs beside them.
const ONE_BY_ONE = ['bun run test', 'bun run build', 'bun run size']

const stop = (message: string): never => {
  console.error(message)
  process.exit(1)
}

const git = (...args: string[]) => {
  const { status, stdout, stderr } = spawnSync('git', args, {
    encoding: 'utf8',
  })
  return { ok: status === 0, output: (stdout + stderr).trim() }
}

const mustGit = (...args: string[]) => {
  const { ok, output } = git(...args)
  return ok ? output : stop(`git ${args[0]} failed:\n${output}`)
}

const readTitle = () => {
  const { status, stdout } = spawnSync(
    'gh',
    ['pr', 'view', '--json', 'title,state'],
    { encoding: 'utf8' },
  )
  if (status !== 0) return undefined
  const { title, state } = JSON.parse(stdout)
  return state === 'OPEN' ? String(title) : undefined
}

mustGit('fetch', '--quiet', 'origin', 'main')
const base = mustGit('rev-parse', 'origin/main')
const head = mustGit('rev-parse', 'HEAD')
const title = readTitle()

console.log(`Checking ${mustGit('log', '-1', '--format=%h %s')}`)
if (mustGit('status', '--porcelain')) {
  console.log('The changes that are not committed are left out.')
}

const copy = realpathSync(mkdtempSync(join(tmpdir(), 'ci-local-')))
process.on('exit', () => {
  git('worktree', 'remove', '--force', copy)
  rmSync(copy, { recursive: true, force: true })
})
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => process.exit(1))
}

mustGit('worktree', 'add', '--quiet', '--detach', copy, head)
const merge = git(
  ...['-C', copy, '-c', 'core.hooksPath=/dev/null'],
  ...['merge', '--quiet', '--no-edit', '--no-gpg-sign', base],
)
if (!merge.ok) stop(`It can't be merged with main:\n${merge.output}`)

// Only what a job on GitHub also has: no token or setting of this shell, and no
// program of this checkout, which `bun run` puts in PATH.
const { PATH = '', HOME, USER, TMPDIR, LANG } = process.env
const env = {
  ...{ HOME, USER, TMPDIR, LANG, CI: 'true' },
  ...{ TITLE: title, BASE: base, HEAD: head },
  PATH: PATH.split(delimiter)
    .filter((folder) => !folder.includes('node_modules'))
    .join(delimiter),
}

const failed: string[] = []

const check = (command: string) =>
  new Promise<void>((done) => {
    const start = performance.now()
    const child = spawn('bash', ['-e', '-c', command], {
      cwd: copy,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (text) => {
        output += text
      })
    }
    child.on('close', (code) => {
      const seconds = ((performance.now() - start) / 1000).toFixed(1)
      if (code !== 0) {
        failed.push(command)
        console.log(output)
      }
      console.log(`${code === 0 ? '✓' : '✗'} ${command} (${seconds} s)`)
      done()
    })
  })

await check(INSTALL)
if (failed.length > 0) stop('\nNothing was checked.')

// Each check runs even when another one fails, so one run shows every problem.
const messages = [
  ...(title === undefined ? [] : [TITLE]),
  // commitlint refuses a range without commits.
  ...(base === head ? [] : [COMMITS]),
]
await Promise.all([...TOGETHER, ...messages].map(check))
for (const command of ONE_BY_ONE) await check(command)

if (title === undefined) {
  console.log('- No open pull request was found, so no title was checked.')
}
if (failed.length > 0) stop(`\nFailed: ${failed.join(', ')}`)
console.log('\nEverything passes.')
