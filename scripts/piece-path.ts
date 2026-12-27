import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// The folder of a piece. Its name becomes a tag and an npm name, so it is kept simple.
export const PIECE_PATH = /^(plugins|packages)\/[a-z0-9][a-z0-9-]*$/

/** The folder of every piece of the repository where the script runs. */
export const findPieces = () =>
  ['packages', 'plugins']
    .filter((folder) => existsSync(folder))
    .flatMap((folder) => readdirSync(folder).map((name) => `${folder}/${name}`))
    .filter((piece) => existsSync(join(piece, 'package.json')))
    .sort()
