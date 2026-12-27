// Puts in the compiled file of a plugin the licences of what it includes. Each
// one asks for its text in every copy, and Storyblok takes only that file.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** What Vite gives of each package, as `build.license` documents it. */
type Licence = {
  name: string
  version: string
  identifier?: string
  text?: string
}

/** They only ask for their text. Read a new one before you add it. */
const ACCEPTED = ['MIT', 'ISC', 'Apache-2.0', 'OFL-1.1']

/** What reaches a plugin through the CSS, or was copied, so Vite doesn't see it.
    The licence of Storyblok's theme is in src/styles/notices.css. */
const NOT_LISTED = [
  '@fontsource-variable/roboto',
  'shadcn',
  'tailwindcss',
  'tw-animate-css',
]

/** Vite's list, which is never written: the text goes in the compiled file. */
const LIST = 'licences.json'

const readLicence = (name: string): Licence => {
  const folder = join(import.meta.dirname, 'node_modules', name)
  const { version, license } = JSON.parse(
    readFileSync(join(folder, 'package.json'), 'utf8'),
  )
  const file = readdirSync(folder).find((one) => /^licen[cs]e/i.test(one))
  return {
    name,
    version,
    identifier: license,
    text: file && readFileSync(join(folder, file), 'utf8').trim(),
  }
}

const write = ({ name, version, identifier, text }: Licence) => {
  if (!text) {
    throw new Error(
      `${name} ${version} has no licence text, so a plugin can't include it`,
    )
  }
  if (!identifier || !ACCEPTED.includes(identifier)) {
    throw new Error(
      `${name} ${version} has ${identifier ? `the licence ${identifier}` : 'no licence in its package.json'}, and packages/ui/licences.ts accepts ${ACCEPTED.join(', ')}`,
    )
  }
  return `${name} ${version} (${identifier})\n\n${text}\n`
}

export const licences = (): Plugin => ({
  name: 'ui:licences',
  apply: 'build',
  enforce: 'post',
  config: () => ({ build: { license: { fileName: LIST } } }),
  generateBundle: {
    // After Vite writes its list, which it does later than the plugins.
    order: 'post',
    handler(_, bundle) {
      const list = bundle[LIST]
      if (list?.type !== 'asset') {
        throw new Error('Vite gave no list of licences: see build.license')
      }
      delete bundle[LIST]
      const listed: Licence[] = JSON.parse(list.source.toString())
      const text = [...listed, ...NOT_LISTED.map(readLicence)]
        .map(write)
        .join(`\n${'-'.repeat(80)}\n\n`)
        // It would end the comment.
        .replaceAll('*/', '* /')
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk' || !output.isEntry) continue
        output.code = `/*!\nThis file includes these packages, with their licences.\n\n${text}*/\n${output.code}`
      }
    },
  },
})
