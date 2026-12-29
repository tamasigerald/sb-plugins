import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { DEMO_LOOK } from '../../../plugins/centra-hotspots/src/demo/look.ts'
import { PLUGINS, SITE } from '../src/plugins.ts'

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
