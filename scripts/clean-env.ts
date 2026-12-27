import { delimiter } from 'node:path'

/**
 * The environment that a job on GitHub also has: no token or setting of this
 * shell, and no program of this checkout, which `bun run` puts in PATH.
 */
export const cleanEnv = () => {
  const { PATH = '', HOME, USER, TMPDIR, LANG } = process.env
  return {
    ...{ HOME, USER, TMPDIR, LANG, CI: 'true' },
    PATH: PATH.split(delimiter)
      .filter((folder) => !folder.includes('node_modules'))
      .join(delimiter),
  }
}
