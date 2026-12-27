import { describe, expect, it } from 'vitest'
import { readLook as readInPlugin } from '../src/look'
import { idsToAsk, readLook } from '../store/look'

const product = (id: number) => ({ id, name: `Item ${id}`, media: [{ id }] })
/** Centra's answer, in Centra's order. */
const ANSWER = [101, 102, 103].map(product)

/** The one of ADR 5: 101 is in two points, and 103 in none. */
const LOOK = {
  format: 1,
  view: 'points',
  image: { id: 9, filename: 'https://a.storyblok.com/f/1/12x8/abc/table.jpg' },
  products: [{ id: 103 }, { id: 101 }, { id: 102 }],
  points: [
    { x: 24.5, y: 61, products: [102, 101] },
    { x: 70, y: 40, products: [101] },
  ],
}

/** The IDs that a store shows. */
const shownOf = (saved: unknown, answer: { id: number }[] = ANSWER) => {
  const look = readLook(saved, answer)
  const idsOf = (products: { id: number }[]) => products.map(({ id }) => id)
  return (
    look && {
      list: idsOf(look.products),
      points: look.points.map(({ x, y, products }) => [x, y, idsOf(products)]),
    }
  )
}

describe('the look of a store', () => {
  it('has the orders of the editor, whatever the order of the answer', () => {
    const expected = {
      list: [103, 101, 102],
      points: [
        [24.5, 61, [102, 101]],
        [70, 40, [101]],
      ],
    }
    expect(shownOf(LOOK)).toEqual(expected)
    expect(shownOf(LOOK, ANSWER.toReversed())).toEqual(expected)
  })

  it('says how to show it, and its image', () => {
    const { view, image } = LOOK
    expect(readLook(LOOK, ANSWER)).toMatchObject({ view, image })
    expect(readLook({ ...LOOK, view: 'list' }, ANSWER)?.view).toBe('list')
  })

  it('skips a missing product in the list and in every point', () => {
    expect(shownOf(LOOK, [product(102), product(103)])).toEqual({
      list: [103, 102],
      // The second one had only 101.
      points: [[24.5, 61, [102]]],
    })
    expect(shownOf(LOOK, [])).toEqual({ list: [], points: [] })
  })

  it('has an unplaced product only in the list', () => {
    const look = shownOf({ ...LOOK, points: [] })
    expect(look).toEqual({ list: [103, 101, 102], points: [] })
  })

  it('has nothing that isn’t in the story', () => {
    expect(shownOf(LOOK, [...ANSWER, product(104)])).toEqual(shownOf(LOOK))
  })
})

// The names of the IDs are the ones of centra.dev: `id` in the Storefront API
// and `product` in the Checkout API, which gives it as a text.
it.each<[string, (id: number) => object]>([
  ['id', (id) => ({ id })],
  ['id as a text', (id) => ({ id: String(id) })],
  ['product', (id) => ({ product: String(id), brand: '1', category: '1' })],
  ['product as a number', (id) => ({ product: id })],
])('finds the products by their %s', (_, toProduct) => {
  const answer = [101, 102].map((id) => toProduct(id) as { id: number })
  const look = readLook(LOOK, answer)
  expect(look?.products).toEqual(answer)
  expect(look?.points[0]?.products).toEqual(answer.toReversed())
})

describe('the IDs to ask Centra for', () => {
  it('are each one once, also the ones of several points', () => {
    expect(idsToAsk(LOOK)).toEqual([[103, 101, 102]])
  })

  it('have the ones that only a point has', () => {
    const points = [{ x: 1, y: 2, products: [101, 104] }]
    expect(idsToAsk({ ...LOOK, points })).toEqual([[103, 101, 102, 104]])
  })

  it('can come in parts', () => {
    expect(idsToAsk(LOOK, 2)).toEqual([[103, 101], [102]])
    expect(idsToAsk(LOOK, 3)).toEqual([[103, 101, 102]])
  })

  it('are only the ones that Centra can have, because it refuses the others', () => {
    const highest = 2 ** 31 - 1
    const products = [{ id: highest + 1 }, { id: highest }]
    expect(idsToAsk({ ...LOOK, products, points: [] })).toEqual([[highest]])
  })

  it.each([
    ['nothing saved', undefined],
    ['no products', { ...LOOK, products: [], points: [] }],
    ['a newer format', { ...LOOK, format: 2 }],
  ])('are no part at all with %s, so nothing is asked', (_, saved) => {
    expect(idsToAsk(saved)).toEqual([])
    expect(idsToAsk(saved, 2)).toEqual([])
  })
})

const withProduct = (value: unknown) => ({
  ...LOOK,
  products: [...LOOK.products, value],
})
const withPoint = (value: unknown) => ({
  ...LOOK,
  points: [...LOOK.points, value],
})
const POINT = { x: 1, y: 2, products: [101] }

const READ: [string, unknown][] = [
  ['a look', LOOK],
  ['a look in a list', { ...LOOK, view: 'list' }],
  ['no products', { ...LOOK, products: [], points: [] }],
  ['a repeated product', withProduct({ id: 103 })],
  [
    'every copy',
    withProduct({ id: 104, uri: 'a', name: 'A', productNumber: '' }),
  ],
  ['a point without products', withPoint({ ...POINT, products: [] })],
  [
    'a point with a repeated product',
    withPoint({ ...POINT, products: [102, 101, 102] }),
  ],
  [
    'a product that only a point has',
    withPoint({ ...POINT, products: [104, 101] }),
  ],
  ['two equal points', withPoint(LOOK.points[1])],
  ['points in the corners', withPoint({ ...POINT, x: 0, y: 100 })],
  ['the image of the Sandbox', { ...LOOK, image: { ...LOOK.image, id: 0 } }],
  ['data of another version', { ...LOOK, more: true }],
  ['a product with more data', withProduct({ id: 104, products: 'more' })],
]
const REFUSED: [string, unknown][] = [
  ['a field that isn’t in the story', undefined],
  ['a field that was never saved', ''],
  ['null', null],
  ['a text', 'table.jpg'],
  ['a number', 7],
  ['a list', [LOOK]],
  ['an empty object', {}],
  ['another plugin’s data', { format: 1, type: 'product', items: [] }],
  ['no format', { ...LOOK, format: undefined }],
  ['a newer format', { ...LOOK, format: 2 }],
  ['an older format', { ...LOOK, format: 0 }],
  ['a format that is a text', { ...LOOK, format: '1' }],
  ['no view', { ...LOOK, view: undefined }],
  ['another view', { ...LOOK, view: 'grid' }],
  ['a view in a list', { ...LOOK, view: ['points'] }],
  ['no image', { ...LOOK, image: undefined }],
  ['an image that is a text', { ...LOOK, image: LOOK.image.filename }],
  ['an image without an ID', { ...LOOK, image: { filename: 'a.jpg' } }],
  ['an image with a wrong ID', { ...LOOK, image: { ...LOOK.image, id: -1 } }],
  ['an image without an address', { ...LOOK, image: { id: 9 } }],
  ['an address that isn’t a text', { ...LOOK, image: { id: 9, filename: 7 } }],
  ['an image with no text', { ...LOOK, image: { id: 9, filename: '' } }],
  ['no products', { ...LOOK, products: undefined }],
  ['products that aren’t a list', { ...LOOK, products: { 0: { id: 101 } } }],
  ['a product that is nothing', withProduct(null)],
  ['a product that is a plain ID', withProduct(104)],
  ['a product without an ID', withProduct({ uri: 'a' })],
  ['an ID that is a text', withProduct({ id: '104' })],
  ['an ID that is 0', withProduct({ id: 0 })],
  ['an ID with decimals', withProduct({ id: 1.5 })],
  ['an ID that is too high', withProduct({ id: 2 ** 53 })],
  ['a URI that isn’t a text', withProduct({ id: 104, uri: 7 })],
  ['a name that is null', withProduct({ id: 104, name: null })],
  [
    'a product number that isn’t a text',
    withProduct({ id: 104, productNumber: 1 }),
  ],
  ['no points', { ...LOOK, points: undefined }],
  ['points that aren’t a list', { ...LOOK, points: { 0: POINT } }],
  ['a point that is nothing', withPoint(null)],
  ['a point without a place', withPoint({ products: [101] })],
  ['a place that is a text', withPoint({ ...POINT, x: '1' })],
  ['a place that isn’t a number', withPoint({ ...POINT, x: Number.NaN })],
  ['a place before the image', withPoint({ ...POINT, x: -0.1 })],
  ['a place after the image', withPoint({ ...POINT, y: 100.1 })],
  ['a point without a list', withPoint({ x: 1, y: 2 })],
  [
    'a point with products like the look’s',
    withPoint({ ...POINT, products: [{ id: 101 }] }),
  ],
  ['a wrong ID in a point', withPoint({ ...POINT, products: ['101'] })],
]

describe('the store and the plugin', () => {
  it.each(READ)('read the same with %s', (_, saved) => {
    const inPlugin = readInPlugin(saved)
    if (typeof inPlugin !== 'object' || !inPlugin)
      throw new Error('The plugin refuses it')
    const all = [...ANSWER, product(104)]
    const { products, points } = inPlugin
    expect(shownOf(saved, all)).toEqual({
      list: products.map(({ id }) => id),
      points: points.map(({ x, y, products }) => [x, y, products]),
    })
    const { view, image } = inPlugin
    expect(readLook(saved, all)).toMatchObject({ view, image })
    expect(idsToAsk(saved).flat()).toEqual(products.map(({ id }) => id))
  })

  it.each(REFUSED)('both refuse %s', (_, saved) => {
    expect([null, 'unreadable', 'newer']).toContain(readInPlugin(saved))
    expect(readLook(saved, ANSWER)).toBeNull()
    expect(idsToAsk(saved)).toEqual([])
  })
})

it('changes nothing of what it gets, and loses nothing of a product', () => {
  const saved = withPoint({ ...POINT, products: [104, 101, 104] })
  const before = structuredClone({ saved, ANSWER })
  const look = readLook(saved, ANSWER)
  idsToAsk(saved, 1)
  expect({ saved, ANSWER }).toEqual(before)
  expect(look?.products[0]).toBe(ANSWER[2])
  expect(look?.points[0]?.products[0]).toBe(ANSWER[1])
})
