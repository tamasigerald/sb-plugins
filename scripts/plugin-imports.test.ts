import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const BIOME = join(ROOT, 'node_modules/.bin/biome')
let folder: string

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'plugin-imports-'))
  copyFileSync(join(ROOT, 'biome.json'), join(folder, 'biome.json'))
})
afterAll(() => rmSync(folder, { recursive: true }))

/** Whether Biome, with this repository's settings, refuses the import. */
const refuses = (path: string, source: string) => {
  const file = join(folder, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `import * as it from '${source}'\nconsole.log(it)\n`)
  const { status, stdout, stderr } = spawnSync(
    BIOME,
    ['lint', '--only=style/noRestrictedImports', '--vcs-enabled=false', path],
    { cwd: folder, encoding: 'utf8' },
  )
  const output = stdout + stderr
  expect(output).toContain('Checked 1 file')
  const isRefused = output.includes('from the ui package only')
  expect(status).toBe(isRefused ? 1 : 0)
  return isRefused
}
const PLUGIN = 'plugins/centra-bundles/src/app.tsx'

describe('a plugin', () => {
  it.each([
    '@base-ui/react/tabs',
    '@radix-ui/react-tabs',
    'radix-ui',
    '@dnd-kit/react',
    '@dnd-kit/react/sortable',
    '@storyblok/mui',
    '@mui/material',
    '@mui/material/Button',
    'antd',
    'antd/es/button',
    'cn',
    'lucide-react',
    'sonner',
    'sonner/dist/styles.css',
    'react-icons',
    'react-icons/fa',
    '@floating-ui/react',
    'react-select',
    'react-dnd',
    '@shadcn/react/message-scroller',
    'embla-carousel-react',
    'input-otp',
    'react-day-picker',
    'react-day-picker/locale',
    'react-resizable-panels',
    'recharts',
  ])('can’t import %s', (source) => {
    expect(refuses(PLUGIN, source)).toBe(true)
  })

  it.each([
    'ui/components/button',
    'ui/components/sonner',
    'ui/lib/icons',
    'react',
    'react-dom/client',
    '@storyblok/field-plugin/react',
    './bundle-list',
  ])('can import %s', (source) => {
    expect(refuses(PLUGIN, source)).toBe(false)
  })
})

it('refuses them too in the demo, which plays a plugin', () => {
  expect(refuses('packages/ui/demo/src/app.tsx', 'sonner')).toBe(true)
})

it('leaves the libraries to packages/ui', () => {
  const path = 'packages/ui/src/components/tabs.tsx'
  expect(refuses(path, '@base-ui/react/tabs')).toBe(false)
})
