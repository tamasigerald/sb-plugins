// Puts what a piece releases in a folder: the compiled file and the manifest of
// a plugin, or the packed file of an npm package. The piece is already built.
// Usage: bun scripts/release-files.ts <plugins/name | packages/name> <folder>
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { PIECE_PATH } from './piece-path.ts'

const [piece = '', folder = ''] = process.argv.slice(2)
const kind = PIECE_PATH.exec(piece)?.[1]

if (!kind || !folder || !existsSync(join(piece, 'package.json'))) {
  throw new Error(`"${piece}" is not a plugin or a package of this repository`)
}

mkdirSync(folder, { recursive: true })

if (kind === 'plugins') {
  // Storyblok takes one file. The template's build also writes an index.html,
  // which only serves the plugin while it is developed.
  const dist = join(piece, 'dist')
  const built = readdirSync(dist).filter((file) => file !== 'index.html')
  if (built.length !== 1 || !built[0]?.endsWith('.js')) {
    throw new Error(
      `${dist} must have one JavaScript file, and it has: ${built.join(', ')}`,
    )
  }
  for (const file of [
    join(dist, built[0]),
    join(piece, 'field-plugin.config.json'),
  ]) {
    copyFileSync(file, join(folder, basename(file)))
  }
} else {
  const { status } = spawnSync(
    'bun',
    ['pm', 'pack', '--destination', resolve(folder)],
    { cwd: piece, stdio: 'inherit' },
  )
  if (status !== 0) throw new Error(`${piece} could not be packed`)
}
