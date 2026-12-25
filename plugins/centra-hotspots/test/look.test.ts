import { describe, expect, it } from 'vitest'
import {
  addToLook,
  addToPoint,
  type Look,
  makePoint,
  moveToPoint,
  orderLook,
  orderPoint,
  readLook,
  removeFromLook,
  removeFromPoint,
  toImage,
  unplacedOf,
  withImage,
  withKeys,
  withKeysOf,
  withoutKeys,
} from '../src/look'

const IMAGE = {
  id: 9,
  filename: 'https://a.storyblok.com/f/1001/1200x800/abc/table.jpg',
}
const OTHER = { id: 10, filename: 'https://a.storyblok.com/f/1001/x/chair.png' }

/** The one of #7: 101 is in two points, and 103 in none. */
const LOOK: Look = {
  view: 'points',
  image: IMAGE,
  products: [{ id: 101 }, { id: 102 }, { id: 103 }],
  points: [
    { x: 24.5, y: 61, products: [102, 101] },
    { x: 70, y: 40, products: [101] },
  ],
}
const saved = (changes: object = {}) => ({ format: 1, ...LOOK, ...changes })

describe('the products and the points', () => {
  it('a product that is added to a point is also added to the look', () => {
    const { products, points } = addToPoint(LOOK, 1, 104)
    expect(products.map(({ id }) => id)).toEqual([101, 102, 103, 104])
    expect(points).toEqual([
      { x: 24.5, y: 61, products: [102, 101] },
      { x: 70, y: 40, products: [101, 104] },
    ])
  })

  it('a product of the look can be in one more point', () => {
    const { products, points } = addToPoint(LOOK, 1, 102)
    expect(products).toEqual(LOOK.products)
    expect(points[1]?.products).toEqual([101, 102])
    expect(points[0]?.products).toEqual([102, 101])
  })

  it('a point has a product once', () => {
    expect(addToPoint(LOOK, 0, 101)).toEqual(LOOK)
  })

  it('a product isn’t added through a point that doesn’t exist', () => {
    expect(addToPoint(LOOK, 5, 104)).toEqual(LOOK)
  })

  it('a product that is added to the look is unplaced, and there once', () => {
    const look = addToLook(LOOK, 104)
    expect(look.products.at(-1)).toEqual({ id: 104 })
    expect(look.points).toEqual(LOOK.points)
    expect(unplacedOf(look)).toEqual([103, 104])
    expect(addToLook(look, 104)).toEqual(look)
  })

  it('a product that is removed from the look leaves all its points', () => {
    // The second one had nothing else, so it goes too.
    expect(removeFromLook(LOOK, 101)).toEqual({
      ...LOOK,
      products: [{ id: 102 }, { id: 103 }],
      points: [{ x: 24.5, y: 61, products: [102] }],
    })
  })

  it('a product that is removed from a point stays in the look and in the others', () => {
    const look = removeFromPoint(LOOK, 0, 101)
    expect(look.products).toEqual(LOOK.products)
    expect(look.points).toEqual([
      { x: 24.5, y: 61, products: [102] },
      { x: 70, y: 40, products: [101] },
    ])
    expect(removeFromPoint(look, 1, 101).points).toHaveLength(1)
  })

  it('a new point is inside the image, with one decimal', () => {
    const { points } = makePoint(LOOK, { x: 33.333, y: -4 }, 103)
    expect(points[2]).toEqual({ x: 33.3, y: 0, products: [103] })
  })

  it('a product that goes to the point where it is stays there', () => {
    expect(moveToPoint(LOOK, 0, 101, 0)).toEqual(LOOK)
  })

  it('a new order never loses a product that it doesn’t have', () => {
    const { products } = orderLook(LOOK, [103, 104, 101])
    expect(products.map(({ id }) => id)).toEqual([103, 101, 102])
    expect(orderPoint(LOOK, 0, [101]).points[0]?.products).toEqual([101, 102])
  })
})

describe('another image', () => {
  it('keeps the points, or leaves all the products unplaced', () => {
    expect(withImage(LOOK, OTHER, 'keep')).toEqual({ ...LOOK, image: OTHER })
    const look = withImage(LOOK, OTHER, 'remove')
    expect(look).toEqual({ ...LOOK, image: OTHER, points: [] })
    expect(unplacedOf(look)).toEqual([101, 102, 103])
  })
})

describe('the key of a point', () => {
  const keysOf = ({ points }: Look) => points.map(({ key }) => key)

  it('is its own, stays with it, and never reaches the story', () => {
    const look = withKeys(LOOK)
    const [one, two] = keysOf(look)
    expect(one).not.toBe(two)
    expect(keysOf(withKeys(look))).toEqual([one, two])
    expect(withoutKeys(look)).toEqual(LOOK)
    for (const point of withoutKeys(look).points)
      expect(point).not.toHaveProperty('key')
  })

  it('is another one when two points have the same', () => {
    const points = LOOK.points.map((point) => ({ ...point, key: 5 }))
    const [one, two] = keysOf(withKeys({ ...LOOK, points }))
    expect(one).toBe(5)
    expect(two).not.toBe(5)
  })

  it('can be known before the point is saved', () => {
    const look = makePoint(withKeys(LOOK), { x: 1, y: 2, key: 7 }, 103)
    expect(keysOf(withKeys(look)).at(-1)).toBe(7)
  })
})

describe('what a story has', () => {
  it.each([undefined, null, ''])('is no look yet: %j', (content) => {
    expect(readLook(content)).toBeNull()
  })

  it('is the look of #7, with the copies of its products', () => {
    const products = [
      { id: 101, uri: 'chair', name: 'Chair', productNumber: 'C1' },
      { id: 102 },
      { id: 103 },
    ]
    expect(readLook(saved({ products }))).toEqual({ ...LOOK, products })
  })

  it('can have no products and no points', () => {
    const look = { ...LOOK, view: 'list', products: [], points: [] }
    expect(readLook({ format: 1, ...look })).toEqual(look)
  })

  it('has every product of a point in its list too', () => {
    const points = [{ x: 0, y: 100, products: [104, 101, 104] }]
    expect(readLook(saved({ points }))).toEqual({
      ...LOOK,
      products: [...LOOK.products, { id: 104 }],
      points: [{ x: 0, y: 100, products: [104, 101] }],
    })
  })

  it('has no point without products', () => {
    const points = [{ x: 1, y: 1, products: [] }, ...LOOK.points]
    expect(readLook(saved({ points }))).toEqual(LOOK)
  })

  it.each([
    ['another plugin’s data', { format: 1, type: 'product', items: [] }],
    ['a text', 'look'],
    ['no format', { ...LOOK }],
    ['a format that isn’t a number', saved({ format: '1' })],
    ['a view that doesn’t exist', saved({ view: 'grid' })],
    ['no image', saved({ image: undefined })],
    ['an image without a file', saved({ image: { id: 9, filename: '' } })],
    [
      'an image whose file isn’t a text',
      saved({ image: { id: 9, filename: 5 } }),
    ],
    ['an image with a wrong ID', saved({ image: { ...IMAGE, id: '9' } })],
    ['products that aren’t a list', saved({ products: {} })],
    ['a product with a wrong ID', saved({ products: [{ id: '101' }] })],
    ['points that aren’t a list', saved({ points: null })],
    [
      'a point outside the image',
      saved({ points: [{ x: 101, y: 1, products: [101] }] }),
    ],
    [
      'a point before the image',
      saved({ points: [{ x: 1, y: -1, products: [101] }] }),
    ],
    [
      'a point without a place',
      saved({ points: [{ x: '1', y: 1, products: [101] }] }),
    ],
    [
      'a point with a wrong ID',
      saved({ points: [{ x: 1, y: 1, products: ['101'] }] }),
    ],
    ['a point without a list', saved({ points: [{ x: 1, y: 1 }] })],
  ])('can’t be read when it is %s', (_, content) => {
    expect(readLook(content)).toBe('unreadable')
  })

  it('is told apart when a newer version saved it', () => {
    expect(readLook({ format: 2 })).toBe('newer')
  })
})

describe('an asset of Storyblok', () => {
  const asset = (changes: object = {}) => ({
    ...IMAGE,
    fieldtype: 'asset',
    name: '',
    alt: 'A table',
    ...changes,
  })

  it('is an image with only its ID and its file', () => {
    expect(toImage(asset())).toEqual(IMAGE)
  })

  it.each([
    'https://a.storyblok.com/f/1/2x2/a/b.PNG',
    'https://a.storyblok.com/f/1/2x2/a/b.webp?v=2',
    // What the Sandbox gives.
    'https://plugin-sandbox.storyblok.com/icon.svg',
  ])('can be %s', (filename) => {
    expect(toImage(asset({ id: 0, filename }))).toEqual({ id: 0, filename })
  })

  it('has a whole address, also when Storyblok leaves out how to ask for it', () => {
    const filename = '//a.storyblok.com/f/1/2x2/a/b.png'
    expect(toImage(asset({ filename }))?.filename).toBe(`https:${filename}`)
  })

  it.each([
    ['nothing', undefined],
    // The SDK takes it as an asset.
    ['null', null],
    ['a document', asset({ filename: 'https://a.storyblok.com/f/1/a/b.pdf' })],
    ['a video', asset({ filename: 'https://a.storyblok.com/f/1/a/b.mp4' })],
    ['a script', asset({ filename: 'javascript:alert(1)//b.png' })],
    ['data', asset({ filename: 'data:image/svg+xml,b.svg' })],
    ['no address', asset({ filename: 'b.png' })],
    ['a file without a name', asset({ filename: '' })],
    ['one without an ID', asset({ id: null })],
  ])('is refused when it is %s', (_, value) => {
    expect(toImage(value)).toBeUndefined()
  })
})

describe('the points of a look that comes from outside', () => {
  const [ONE, TWO] = [
    { x: 10, y: 10, products: [101], key: 1 },
    { x: 10, y: 10, products: [102], key: 2 },
  ]
  const keysOf = (points: Look['points']) =>
    withKeysOf({ ...LOOK, points }, [ONE, TWO]).points.map(({ key }) => key)

  it.each([
    ['their place and their products', [{ ...TWO }, { ...ONE }], [2, 1]],
    [
      'their place, when their products changed',
      [
        { ...ONE, products: [103] },
        { ...ONE, products: [101] },
      ],
      [2, 1],
    ],
    ['their products, when they moved', [{ ...TWO, x: 90 }], [2]],
  ])('are known by %s', (_, points, keys) => {
    const read = points.map(({ key: _, ...point }) => point)
    expect(keysOf(read)).toEqual(keys)
  })

  it('are known by their place before their products', () => {
    const points = [{ x: 10, y: 10, products: [102] }]
    const known = [ONE, { ...TWO, x: 90 }]
    const { points: read } = withKeysOf({ ...LOOK, points }, known)
    expect(read[0]?.key).toBe(1)
  })

  it('are new when nothing is the same', () => {
    expect(keysOf([{ x: 1, y: 1, products: [103] }])).toEqual([undefined])
  })
})
