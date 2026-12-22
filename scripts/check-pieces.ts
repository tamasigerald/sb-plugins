// Checks what sherif can't know: that every piece is strict, and that CI,
// release-please and npm can handle it.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { PIECE_PATH } from './piece-path.ts'

const TSC = join(import.meta.dirname, '../node_modules/.bin/tsc')
const RELEASE_FILES = [
  'release-please-config.json',
  '.release-please-manifest.json',
] as const
const REPOSITORY_URL =
  /^(git\+)?https:\/\/github\.com\/tamasigerald\/sb-plugins(\.git)?$/

// What tsconfig.base.json turns on, and the parts of "strict" that a piece could turn off.
const STRICT_OPTIONS = [
  'strict',
  'noUncheckedIndexedAccess',
  'noFallthroughCasesInSwitch',
  'noImplicitOverride',
]
const PART_OF_STRICT =
  /^(strict.+|alwaysStrict|noImplicitAny|noImplicitThis|useUnknownInCatchVariables)$/

type PackageJson = {
  name?: string
  private?: boolean
  scripts?: Record<string, string>
  repository?: { url?: string; directory?: string }
}

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8'))

const pieces = ['packages', 'plugins']
  .filter((folder) => existsSync(folder))
  .flatMap((folder) => readdirSync(folder).map((name) => `${folder}/${name}`))
  .filter((piece) => existsSync(join(piece, 'package.json')))

const released = {
  'release-please-config.json': Object.keys(
    readJson<{ packages: object }>('release-please-config.json').packages,
  ),
  '.release-please-manifest.json': Object.keys(
    readJson<object>('.release-please-manifest.json'),
  ),
}

const isStrict = (piece: string) => {
  const { stdout } = spawnSync(TSC, ['--showConfig', '-p', piece], {
    encoding: 'utf8',
  })
  try {
    const { compilerOptions } = JSON.parse(stdout)
    return (
      STRICT_OPTIONS.every((option) => compilerOptions[option] === true) &&
      !Object.entries(compilerOptions).some(
        ([option, value]) => PART_OF_STRICT.test(option) && value === false,
      )
    )
  } catch {
    return false
  }
}

const problems = pieces.flatMap((piece) => {
  const isPlugin = piece.startsWith('plugins/')
  const {
    name,
    private: isPrivate,
    scripts,
    repository,
  } = readJson<PackageJson>(join(piece, 'package.json'))
  const isNpmPackage = !isPlugin && !isPrivate
  const isReleased = isPlugin || isNpmPackage
  const found: string[] = []

  if (!PIECE_PATH.test(piece)) {
    found.push('its folder needs a name of lowercase letters, digits and "-"')
  }
  if (name !== basename(piece)) {
    found.push(`its name must be "${basename(piece)}", like its folder`)
  }
  for (const script of ['typecheck', 'test', ...(isPlugin ? ['build'] : [])]) {
    if (!scripts?.[script]) {
      found.push(`it has no "${script}" script, so CI would skip it`)
    }
  }
  if (!isStrict(piece)) {
    found.push(
      'its tsconfig.json must be as strict as ../../tsconfig.base.json, so extend it',
    )
  }
  if (isNpmPackage) {
    const isThisRepository =
      REPOSITORY_URL.test(repository?.url ?? '') &&
      repository?.directory === piece
    if (!isThisRepository) {
      found.push(
        `its "repository" must have the URL of this repository, which npm checks, and the directory "${piece}"`,
      )
    }
  }
  for (const file of RELEASE_FILES) {
    const isListed = released[file].includes(piece)
    if (isReleased && !isListed) {
      found.push(`it is missing from ${file}, so it would never be released`)
    }
    if (!isReleased && isListed) {
      found.push(`it is private, so it can't be in ${file}`)
    }
  }
  return found.map((problem) => `${piece}: ${problem}`)
})

for (const file of RELEASE_FILES) {
  for (const path of released[file]) {
    if (!pieces.includes(path)) {
      problems.push(`${path}: it is in ${file}, but it doesn't exist`)
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
