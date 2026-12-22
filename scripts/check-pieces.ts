// Checks what sherif can't know: that CI and release-please see every piece.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { PIECE_PATH } from './piece-path.ts'

const TSC = join(import.meta.dirname, '../node_modules/.bin/tsc')
const RELEASE_FILES = [
  'release-please-config.json',
  '.release-please-manifest.json',
] as const
const REPOSITORY = 'github.com/tamasigerald/sb-plugins'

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
      'its tsconfig.json must extend ../../tsconfig.base.json and stay strict',
    )
  }
  if (!isPlugin && !isPrivate) {
    const isThisRepository =
      repository?.url?.includes(REPOSITORY) && repository.directory === piece
    if (!isThisRepository) {
      found.push(
        `its "repository" must have the URL of ${REPOSITORY}, which npm checks, and the directory "${piece}"`,
      )
    }
  }
  if (!isPlugin && isPrivate) {
    for (const file of RELEASE_FILES) {
      if (released[file].includes(piece)) {
        found.push(`it is private, so it can't be in ${file}`)
      }
    }
  } else {
    for (const file of RELEASE_FILES) {
      if (!released[file].includes(piece)) {
        found.push(`it is missing from ${file}, so it would never be released`)
      }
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
