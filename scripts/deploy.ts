// Builds a plugin and publishes it to the maintainer's own Storyblok account,
// with the settings of `.env.storyblok`, at the root of the main checkout.
// Usage: bun run deploy <plugin> [--name <name>] [--yes]
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { parseArgs, parseEnv } from 'node:util'
import { PIECE_PATH } from './piece-path.ts'

const CLI = resolve('node_modules/.bin/field-plugin')
const USAGE = 'Usage: bun run deploy <plugin> [--name <name>] [--yes]'
const TOKEN_PAGE = 'https://app.storyblok.com/#/me/account?tab=token'
const NOTHING = 'Nothing was published.'

// What the CLI accepts. It doesn't check `--name` itself.
const PLUGIN_NAME = /^[a-z0-9-]+$/
const PRINTABLE = /^[!-~]+$/

// Where the CLI looks for the plugin's name, and where Storyblok shows it.
const PLACES = new Map([
  [
    'my-plugins',
    {
      api: 'https://mapi.storyblok.com/v1/field_types/',
      page: 'https://app.storyblok.com/#/me/plugins',
    },
  ],
  [
    'partner-portal',
    {
      api: 'https://mapi.storyblok.com/v1/partner_field_types/',
      page: 'https://app.storyblok.com/#/partner/fields',
    },
  ],
  [
    'organization',
    {
      api: 'https://app.storyblok.com/v1/org_field_types/',
      page: 'https://app.storyblok.com/#/me/org/fields',
    },
  ],
])
const LAST_PAGE = 100

const stop = (message: string): never => {
  console.error(message)
  process.exit(1)
}

const git = (...args: string[]) => {
  const { status, stdout } = spawnSync('git', args, {
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    timeout: 20_000,
  })
  return status === 0 ? stdout.trim() : undefined
}

const readArguments = () => {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { name: { type: 'string' }, yes: { type: 'boolean' } },
    })
    const [plugin, ...others] = positionals
    if (!plugin || others.length > 0) {
      return stop(`Say which plugin to publish.\n${USAGE}`)
    }
    return { ...values, plugin }
  } catch (error) {
    return stop(`${error instanceof Error ? error.message : error}\n${USAGE}`)
  }
}

const readSettings = () => {
  const shared = git('rev-parse', '--path-format=absolute', '--git-common-dir')
  if (!shared) return stop('This command needs the git repository.')
  const file = join(dirname(shared), '.env.storyblok')
  if (!existsSync(file)) {
    return stop(
      `Create ${file} from .env.storyblok.example. Its STORYBLOK_PERSONAL_ACCESS_TOKEN comes from ${TOKEN_PAGE}`,
    )
  }
  const {
    STORYBLOK_PERSONAL_ACCESS_TOKEN: token = '',
    STORYBLOK_PLUGIN_PREFIX: prefix = '',
    STORYBLOK_PLUGIN_SCOPE: scope,
  } = parseEnv(readFileSync(file, 'utf8'))

  // The messages don't repeat a value: it could be the token, in the wrong line.
  if (!PRINTABLE.test(token)) {
    return stop(
      `STORYBLOK_PERSONAL_ACCESS_TOKEN in ${file} is empty or isn't a token. Get one from ${TOKEN_PAGE}`,
    )
  }
  if (prefix && !PLUGIN_NAME.test(prefix)) {
    return stop(
      `STORYBLOK_PLUGIN_PREFIX in ${file} can only have a-z, 0-9 and "-".`,
    )
  }
  const placeName = scope || 'my-plugins'
  const place = PLACES.get(placeName)
  if (!place) {
    return stop(
      `STORYBLOK_PLUGIN_SCOPE in ${file} must be one of: ${[...PLACES.keys()].join(', ')}.`,
    )
  }
  return { file, token, prefix, place: { ...place, name: placeName } }
}

/** The code that is checked out, and why it isn't an up-to-date `main`. */
const readCode = () => {
  const branch = git('branch', '--show-current')
  const hasChanges =
    git('status', '--porcelain', '--untracked-files=normal') !== ''
  const reasons: string[] = []
  if (branch !== 'main') {
    reasons.push(branch ? `it is the branch "${branch}"` : 'it is on no branch')
  } else {
    // Asks GitHub, because `origin/main` is only as new as the last fetch.
    const answer = git('ls-remote', 'origin', 'refs/heads/main')
    const latest = answer?.match(/^(\w+)\trefs\/heads\/main$/m)?.[1]
    if (!latest) {
      reasons.push("GitHub couldn't be asked whether main is up to date")
    } else if (latest !== git('rev-parse', 'HEAD')) {
      reasons.push('its commit is not the last one of main on GitHub')
    }
  }
  if (hasChanges) reasons.push('it has uncommitted changes')
  return {
    branch: branch || 'none',
    commit: git('log', '-1', '--format=%h %s'),
    hasChanges,
    warning:
      reasons.length > 0
        ? `This isn't an up-to-date main without changes: ${reasons.join(', and ')}.`
        : undefined,
  }
}

const { plugin, yes, name: otherName } = readArguments()
const folder = `plugins/${plugin}`
if (!PIECE_PATH.test(folder) || !existsSync(join(folder, 'package.json'))) {
  stop(`There is no plugin "${plugin}" in plugins/.\n${USAGE}`)
}
if (otherName !== undefined && !PLUGIN_NAME.test(otherName)) {
  stop('The --name of a plugin can only have a-z, 0-9 and "-".')
}
const { file, token, prefix, place } = readSettings()
const ownName = prefix + plugin
const name = otherName ?? ownName

// Both programs get only this. The CLI also gets the token.
const env = { PATH: process.env.PATH, HOME: process.env.HOME }

const build = spawnSync(process.execPath, ['run', 'build'], {
  cwd: folder,
  env,
  stdio: ['ignore', 'inherit', 'inherit'],
})
if (build.status !== 0) stop(`The build failed. ${NOTHING}`)

const code = readCode()
if (yes && code.warning && name === ownName) {
  stop(
    `${code.warning} With --yes, only a test version can be published from it, with another --name. ${NOTHING}`,
  )
}

/** Whether the place has a plugin with this name, which the CLI would update. */
const isPublished = async () => {
  for (let page = 1; page <= LAST_PAGE; page++) {
    const response = await fetch(`${place.api}?page=${page}`, {
      headers: { Authorization: token },
      signal: AbortSignal.timeout(30_000),
    }).catch(() => stop(`Storyblok couldn't be reached. ${NOTHING}`))
    if (response.status === 401 || response.status === 403) {
      stop(
        `Storyblok refused the token in ${file} for ${place.name} (${response.status}). Get a new one from ${TOKEN_PAGE}, or choose another STORYBLOK_PLUGIN_SCOPE. ${NOTHING}`,
      )
    }
    const answer = (await response.json().catch(() => undefined)) as
      | { field_types?: { name: string }[] }
      | undefined
    const plugins = answer?.field_types
    if (!response.ok || !Array.isArray(plugins)) {
      return stop(
        `Storyblok didn't give the list of plugins (${response.status}). ${NOTHING}`,
      )
    }
    if (plugins.length === 0) return false
    if (plugins.some((published) => published.name === name)) return true
  }
  return false
}

const action = (await isPublished())
  ? 'updates the plugin that has this name'
  : 'creates a new plugin'
console.log(`
Name     ${name}
Place    ${place.name}
Action   ${action}
Branch   ${code.branch}
Commit   ${code.commit}
Changes  ${code.hasChanges ? 'some, without a commit' : 'none'}
`)

const ask = async (question: string) => {
  const lines = createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: `${question} [y/N] `,
  })
  lines.prompt()
  for await (const line of lines) return /^y(es)?$/i.test(line.trim())
  return false
}

if (yes) {
  if (code.warning) console.log(code.warning)
} else {
  const question = code.warning
    ? `${code.warning} Publish it anyway?`
    : 'Publish it?'
  if (!(await ask(question))) stop(NOTHING)
}

console.log('Publishing…')
const cli = spawnSync(
  CLI,
  ['deploy', '--skipPrompts', `--name=${name}`, `--scope=${place.name}`],
  {
    cwd: folder,
    env: { ...env, STORYBLOK_PERSONAL_ACCESS_TOKEN: token },
    encoding: 'utf8',
    // The limit would stop the CLI while it publishes.
    maxBuffer: Number.POSITIVE_INFINITY,
    stdio: ['ignore', 'pipe', 'pipe'],
  },
)
const output = `${cli.stdout ?? ''}${cli.stderr ?? ''}`
if (cli.error && cli.pid === 0) {
  stop(`Storyblok's CLI didn't start. Run bun install. ${NOTHING}`)
}
if (cli.status !== 0 && output.includes('DUPLICATED_NAME')) {
  stop(
    `The name ${name} is taken, by another account or in another place of yours. Choose another STORYBLOK_PLUGIN_PREFIX in ${file}, or a --name. ${NOTHING}`,
  )
}
console.log(output.replaceAll(token, '***'))
if (cli.status !== 0) {
  stop(
    `Storyblok's CLI failed, and ${name} may have been published. Look at ${place.page}`,
  )
}
