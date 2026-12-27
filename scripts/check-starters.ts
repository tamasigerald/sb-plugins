// Checks each starter as the deploy button copies it: its folder alone, where
// nothing of this repository can be found, with the packages that npm has. Then
// it builds the starter as Vercel does, and asks the function that comes out.
// Usage: bun run check:starters
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanEnv } from './clean-env.ts'

const VERCEL = 'vercel@69.10.0'

const INSTALL = 'bun ci'
const CHECKS = {
  types: 'bun run typecheck',
  tests: 'bun run test',
  vulnerabilities: 'bun audit --prod --audit-level=high',
  // Vercel's CLI reads the project from a file, so it needs no account. The
  // function that it builds has its own copy of its dependencies, and here no
  // settings. A file in `static` would be public.
  'build for Vercel': `
    mkdir .vercel
    echo '{"projectId":"none","orgId":"none","settings":{}}' > .vercel/project.json
    bunx ${VERCEL} build --yes --standalone
    test ! -e .vercel/output/static
    cd .vercel/output/functions/index.func
    node --input-type=module --eval "
      const { default: server } = await import('./src/server.mjs')
      const { status } = await server.fetch(new Request('https://example.com/v1/health'))
      if (status !== 503) throw new Error('Without settings, the health answered ' + status)
    "`,
}

const env = { ...cleanEnv(), VERCEL_TELEMETRY_DISABLED: '1' }

const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'starters-')))
process.on('exit', () => rmSync(temporary, { recursive: true, force: true }))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => process.exit(1))
}

/** What git has, or would have: not the settings, nor what is installed. */
const copy = (folder: string, to: string) => {
  const { status, stdout, stderr } = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: folder, encoding: 'utf8' },
  )
  if (status !== 0) throw new Error(`git ls-files failed: ${stderr}`)
  for (const file of stdout.split('\0').filter(Boolean)) {
    // A deleted file stays in the list until the commit.
    if (existsSync(join(folder, file))) {
      cpSync(join(folder, file), join(to, file))
    }
  }
}

const failed = readdirSync('starters').flatMap((starter) => {
  const cwd = join(temporary, starter)
  copy(join('starters', starter), cwd)

  const passes = (name: string, command: string) => {
    console.log(`\n${starter}: ${name}`)
    const { status } = spawnSync('bash', ['-e', '-c', command], {
      ...{ cwd, env },
      stdio: ['ignore', 'inherit', 'inherit'],
    })
    return status === 0
  }

  if (!passes('install', INSTALL)) return [`${starter} (install)`]
  // Each check runs even when another one fails, so one run shows every problem.
  return Object.entries(CHECKS)
    .filter(([name, command]) => !passes(name, command))
    .map(([name]) => `${starter} (${name})`)
})

if (failed.length > 0) {
  console.error(`\nFailed: ${failed.join(', ')}`)
  process.exit(1)
}
console.log('\nEvery starter works on its own.')
