import { readFileSync } from 'node:fs'
import { demoProducts } from 'ui/demo/catalogue'
import { expect, test } from 'vitest'
import { DEMO_LOOK } from '../../../plugins/centra-hotspots/src/demo/look.ts'
import { PLUGINS, SITE } from '../src/plugins.ts'
import { firstTable } from '../src/tasks.ts'

test('the look of centra-hotspots is the one of its demo mode, with its image in a file', () => {
  const { start } = PLUGINS.find(({ id }) => id === 'centra-hotspots') ?? {}
  const { image, ...look } = start as { image: { filename: string } }
  const { image: drawing, ...demo } = DEMO_LOOK
  expect(look).toEqual({ format: 1, ...demo })

  expect(image.filename.startsWith(`${SITE}/looks/`)).toBe(true)
  const file = new URL(
    `../public${new URL(image.filename).pathname}`,
    import.meta.url,
  )
  // The same drawing. Only the title of the file, which nobody sees, is new.
  const [, svg = ''] = drawing.filename.split(',')
  const drawn = readFileSync(file, 'utf8').replace(/<title>.*?<\/title>/, '')
  expect(drawn.trim()).toBe(decodeURIComponent(svg))
})

test('the picture of the first task is the first table that shoppers see', () => {
  const { start } = PLUGINS.find(({ id }) => id === 'centra-bundles') ?? {}
  const table = demoProducts.find(({ id }) => id === firstTable(start))
  const [, svg = ''] = table?.picture?.url.split(',') ?? []
  const file = new URL('../public/tables/ink.svg', import.meta.url)
  // Biome asks for a title or for this.
  const drawing = readFileSync(file, 'utf8').replace(' aria-hidden="true"', '')
  expect(drawing.trim()).toBe(decodeURIComponent(svg))
})
