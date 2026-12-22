// Git's pre-push hook. Reads what is being pushed from stdin, one line per ref:
// <local ref> <local commit> <remote ref> <remote commit>
import { readFileSync } from 'node:fs'
import conventional from '@commitlint/config-conventional'

const TYPES = conventional.rules['type-enum'][2]
const BRANCH_NAME = new RegExp(
  `^(${TYPES.join('|')})/(\\d+-)?(?=[a-z0-9-]*[a-z])[a-z0-9]+(-[a-z0-9]+)*$`,
)
const BRANCH_REF = 'refs/heads/'
const NO_COMMIT = /^0+$/

const wrongNames = readFileSync(0, 'utf8')
  .split('\n')
  .map((line) => line.split(' '))
  .flatMap(([, localCommit = '', remoteRef = '', remoteCommit = '']) => {
    const isNewBranch =
      remoteRef.startsWith(BRANCH_REF) &&
      NO_COMMIT.test(remoteCommit) &&
      !NO_COMMIT.test(localCommit)
    return isNewBranch ? [remoteRef.slice(BRANCH_REF.length)] : []
  })
  .filter((name) => name !== 'main' && !BRANCH_NAME.test(name))

if (wrongNames.length > 0) {
  for (const name of wrongNames) {
    console.error(`"${name}" is not a valid branch name.`)
  }
  console.error(
    `\nUse <type>/<issue>-<words>, such as feat/9-bundles-field. Leave the number out when there is no issue.\nTypes: ${TYPES.join(', ')}.\nRename it with: git branch -m <new name>`,
  )
  process.exit(1)
}
