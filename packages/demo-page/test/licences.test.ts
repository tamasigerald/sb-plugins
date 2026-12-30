import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'vite'
import { describe, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '../../..')
const UI = join(ROOT, 'packages/ui/node_modules')

/** The folder of the package that a file belongs to. */
const PACKAGE = /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/

/** What the build puts in a plugin, without asking Vite for its list. */
const packagesIn = async (root: string) => {
  const folders = new Set<string>()
  await build({
    root,
    logLevel: 'silent',
    build: { write: false },
    plugins: [
      {
        name: 'test:packages',
        generateBundle(_, bundle) {
          for (const output of Object.values(bundle)) {
            if (output.type !== 'chunk') continue
            for (const id of output.moduleIds) {
              const [folder] = PACKAGE.exec(id) ?? []
              if (folder && !id.startsWith('\0')) folders.add(folder)
            }
          }
        },
      },
    ],
  })
  return [...folders]
}

// Whole files are compared with `includes`, so that a failure doesn't print them.
const licenceOf = (folder: string) => {
  const { name, version } = JSON.parse(
    readFileSync(join(folder, 'package.json'), 'utf8'),
  )
  const file = readdirSync(folder).find((one) => /^licen[cs]e/i.test(one)) ?? ''
  return {
    title: `${name} ${version} (`,
    text: readFileSync(join(folder, file), 'utf8').trim(),
  }
}

test('the page has the licence of every package that the build put in it', async () => {
  const page = join(import.meta.dirname, '..')
  const written = readFileSync(join(page, 'dist/licences.md'), 'utf8')
  const packages = (await packagesIn(page)).map(licenceOf)
  expect(packages.map(({ title }) => title.split(' ')[0])).toContain(
    'react-dom',
  )
  const flat = (text: string) => text.replaceAll(/[>\s]+/g, ' ')
  for (const { title, text } of packages) {
    expect(flat(written).includes(flat(text)), title).toBe(true)
  }
})

describe.each(readdirSync(join(ROOT, 'plugins')))('the compiled %s', (id) => {
  const root = join(ROOT, 'plugins', id)
  const compiled = readFileSync(join(root, 'dist/index.js'), 'utf8')

  test('starts with the licences', () => {
    expect(compiled.slice(0, 22)).toBe('/*!\nThis file includes')
  })

  test('has the licence of every package that the build put in it', async () => {
    const packages = await packagesIn(root)
    expect(packages.length).toBeGreaterThan(15)
    for (const { title, text } of packages.map(licenceOf)) {
      expect(compiled.includes(title), title).toBe(true)
      expect(compiled.includes(text), title).toBe(true)
    }
  })

  test.each([
    'tailwindcss',
    'tw-animate-css',
    'shadcn',
    '@fontsource-variable/roboto',
  ])('has the licence of %s, which Vite doesn’t list', (name) => {
    const { title, text } = licenceOf(join(UI, name))
    expect(compiled.includes(title), title).toBe(true)
    expect(compiled.includes(text), title).toBe(true)
  })

  test('has the licence of Storyblok’s theme once', () => {
    expect(compiled.split('Copyright (c) 2024 Storyblok GmbH')).toHaveLength(2)
  })
})
