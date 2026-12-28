// Prints the pieces whose tests CI runs, each in a job of its own. There are none
// when a pull request only changes documentation that no test of a piece reads.
// Usage: bun scripts/ci-pieces.ts [<commit to compare with>]
import { spawnSync } from 'node:child_process'
import { findPieces } from './piece-path.ts'

// Not the README of a piece, because its tests read it.
const DOCUMENTATION =
  /^(docs\/.+|(AGENTS|CLAUDE|CONTRIBUTING|DESIGN|GLOSSARY|README|SECURITY)\.md)$/

const [base] = process.argv.slice(2)

const findChanges = (from: string) => {
  // A renamed file counts in both places, since code can be moved to `docs/`.
  const { status, stdout, stderr } = spawnSync(
    'git',
    ['diff', '--name-only', '--no-renames', from, 'HEAD'],
    { encoding: 'utf8' },
  )
  if (status !== 0) throw new Error(`git diff failed: ${stderr}`)
  return stdout.split('\n').filter(Boolean)
}

const changes = base ? findChanges(base) : []
const isOnlyDocumentation =
  changes.length > 0 && changes.every((file) => DOCUMENTATION.test(file))

console.log(`list=${JSON.stringify(isOnlyDocumentation ? [] : findPieces())}`)
