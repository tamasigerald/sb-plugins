// Records what each compiled plugin weighs, and refuses one that is too heavy
// or in more than one file. The pieces are already built.
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

// Compressed, as an editor's browser downloads it. The demo of packages/ui uses
// every shared component and was 281 kB in December 2026: this is 15% more.
const LIMIT = 323_000

const kB = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`

const foldersIn = (parent: string) =>
  existsSync(parent)
    ? readdirSync(parent, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => `${parent}/${name}`)
    : []

// In packages/, only the demo of packages/ui is compiled as a plugin.
const plugins = [
  ...foldersIn('packages').filter((piece) =>
    existsSync(join(piece, 'field-plugin.config.json')),
  ),
  ...foldersIn('plugins'),
]

const problems: string[] = []
const rows: string[] = []

for (const plugin of plugins) {
  const dist = join(plugin, 'dist')
  // The template's build also writes an index.html, which is never deployed.
  const built = existsSync(dist)
    ? readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter(
        (file) => file !== 'index.html',
      )
    : []
  const [file] = built
  if (built.length !== 1 || !file?.endsWith('.js')) {
    problems.push(
      `${plugin}: its build must be one JavaScript file, and it is: ${built.join(', ') || 'nothing'}`,
    )
    continue
  }
  const content = readFileSync(join(dist, file))
  const compressed = gzipSync(content).length
  rows.push(
    `| ${plugin} | ${kB(content.length)} | ${kB(compressed)} | ${kB(LIMIT)} |`,
  )
  if (compressed > LIMIT) {
    problems.push(
      `${plugin}: it is ${kB(compressed)} compressed, and the limit is ${kB(LIMIT)}. Use less, or agree on a new limit in scripts/plugin-size.ts`,
    )
  }
}

if (plugins.length === 0) problems.push('There is no plugin to measure')

const table = [
  '| Compiled plugin | Size | Compressed (gzip) | Limit, compressed |',
  '|---|---|---|---|',
  ...rows,
].join('\n')
console.log(table)
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`)
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
