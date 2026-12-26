import type { Product } from 'sb-centra-client'
import { describe, expect, it } from 'vitest'
import { itemsOf } from '../src/bundle-items'
import { readSavedOrders } from '../src/saved-orders'
import { sectionsOf } from '../store/checkout'
import { orderSections } from '../store/order-sections'
import { orderWithFields } from '../store/several-fields'

const product = (id: number) => ({ id, name: `Product ${id}` })

/** What the story has, with one bundle. */
const saved = (...sections: { id: number; products: number[] }[]) => ({
  format: 1,
  bundles: [{ id: 501, sections }],
})

/** The IDs of each section, after the function. */
const order = (
  orders: unknown,
  sections: { id: number; items: { id: number }[] }[],
) =>
  orderSections(orders, 501, sections).map(({ id, items }) => [
    id,
    items.map((item) => item.id),
  ])

const SECTIONS = [
  { id: 12, quantity: 1, items: [101, 102, 103].map(product) },
  { id: 11, quantity: 2, items: [201, 202].map(product) },
]

const CENTRAS = [
  [12, [101, 102, 103]],
  [11, [201, 202]],
]

describe('a bundle with a saved order', () => {
  it('has the products of each section in the editor’s order', () => {
    const orders = saved(
      { id: 11, products: [202, 201] },
      { id: 12, products: [103, 101, 102] },
    )
    expect(order(orders, SECTIONS)).toEqual([
      [12, [103, 101, 102]],
      [11, [202, 201]],
    ])
  })

  it('has a product that Centra added at the end of its section', () => {
    const orders = saved({ id: 12, products: [103] })
    expect(order(orders, SECTIONS)[0]).toEqual([12, [103, 101, 102]])
  })

  it('skips a missing product', () => {
    const orders = saved({ id: 12, products: [103, 999, 102, 101] })
    expect(order(orders, SECTIONS)[0]).toEqual([12, [103, 102, 101]])
  })

  it('has a new section in Centra’s order', () => {
    const orders = saved({ id: 11, products: [202, 201] })
    expect(order(orders, SECTIONS)).toEqual([CENTRAS[0], [11, [202, 201]]])
  })

  it('has no section that Centra no longer has', () => {
    const orders = saved(
      { id: 13, products: [102, 101] },
      { id: 11, products: [202, 201] },
    )
    expect(order(orders, SECTIONS)).toEqual([CENTRAS[0], [11, [202, 201]]])
  })
})

describe('Centra’s order', () => {
  it('stays in a bundle that isn’t in the list', () => {
    const orders = {
      format: 1,
      bundles: [{ id: 502, sections: [{ id: 12, products: [103, 101] }] }],
    }
    expect(order(orders, SECTIONS)).toEqual(CENTRAS)
  })

  const SAVED = saved({ id: 12, products: [103, 102, 101] })
  const bundles = (value: unknown) => ({ format: 1, bundles: value })
  const sections = (value: unknown) => bundles([{ id: 501, sections: value }])
  it.each([
    ['a field that isn’t in the story', undefined],
    ['a field that was never saved', ''],
    ['null', null],
    ['a text', 'orders'],
    ['a number', 7],
    ['a list', [SAVED]],
    ['another plugin’s data', { items: [1] }],
    ['no format', { bundles: SAVED.bundles }],
    ['a newer format', { ...SAVED, format: 2 }],
    ['a format that is a text', { ...SAVED, format: '1' }],
    ['no bundles', { format: 1 }],
    ['bundles that aren’t a list', bundles({ id: 501 })],
    ['a bundle that is nothing', bundles([null])],
    ['a bundle without sections', bundles([{ id: 501 }])],
    ['sections that aren’t a list', sections('12')],
    ['a section that is nothing', sections([null])],
    ['a section without products', sections([{ id: 12 }])],
    [
      'products that aren’t a list',
      sections([{ id: 12, products: { 0: 103 } }]),
    ],
    ['products that aren’t IDs', sections([{ id: 12, products: [null, {}] }])],
  ])('stays with %s', (_, content) => {
    expect(order(content, SECTIONS)).toEqual(CENTRAS)
  })

  // The plugin reads nothing of such a field, so the store doesn't either.
  const RIGHT = { id: 12, products: [103, 102, 101] }
  it.each([
    [
      'a product that is nothing',
      sections([{ id: 12, products: [103, null] }]),
    ],
    ['a product whose ID is a text', sections([{ id: 12, products: ['103'] }])],
    ['a product whose ID is 0', sections([{ id: 12, products: [103, 0] }])],
    ['a product with decimals', sections([{ id: 12, products: [103, 1.5] }])],
    ['another section that is nothing', sections([RIGHT, null])],
    ['another section without an ID', sections([RIGHT, { products: [201] }])],
    ['another section without products', sections([RIGHT, { id: 11 }])],
    [
      'another bundle that is nothing',
      bundles([{ id: 501, sections: [RIGHT] }, null]),
    ],
    [
      'another bundle without an ID',
      bundles([{ id: 501, sections: [RIGHT] }, { sections: [] }]),
    ],
    [
      'another bundle without sections',
      bundles([{ id: 501, sections: [RIGHT] }, { id: 502 }]),
    ],
  ])('stays, as in the plugin, with %s', (_, content) => {
    expect(readSavedOrders(content)).toBe('unreadable')
    expect(order(content, SECTIONS)).toEqual(CENTRAS)
  })
})

// The names of the fields are the ones of centra.dev: `Bundle` and
// `BundleSection` of the Storefront API, and `/bundles/{product}` of the Checkout
// API, which gives some IDs as text and others as numbers.
describe.each<[string, (id: number) => number | string]>([
  ['numbers', (id) => id],
  ['texts', String],
])('with IDs that are %s', (_, toId) => {
  const orders = saved({ id: 12, products: [103, 999, 101] })

  it('orders a bundle of the Storefront API', () => {
    const items = [101, 102, 103].map((id) => ({
      ...product(id),
      id: toId(id),
      media: [{ altText: null }],
    }))
    const bundle = { sections: [{ id: toId(12), quantity: 2, items }] }
    expect(orderSections(orders, toId(501), bundle.sections)).toEqual([
      { id: toId(12), quantity: 2, items: [items[2], items[0], items[1]] },
    ])
  })

  it('orders a bundle of the Checkout API', () => {
    const [shirt, scarf, hat] = [101, 102, 103].map((id) => ({
      product: toId(id),
      name: `Product ${id}`,
      prices: { 8: { price: '20.00 EUR' } },
    }))
    if (!shirt || !scarf || !hat) throw new Error('A product is missing')
    const bundle = {
      product: toId(501),
      bundleInfo: {
        sections: [
          { section: toId(12), quantity: 2, products: [101, 102, 103, 104] },
          { section: toId(11), quantity: 1 },
        ].map((section) => ({
          ...section,
          products: section.products?.map(toId),
        })),
      },
    }
    expect(
      orderSections(orders, bundle.product, bundle.bundleInfo.sections),
    ).toEqual([
      {
        section: toId(12),
        quantity: 2,
        products: [103, 101, 102, 104].map(toId),
      },
      { section: toId(11), quantity: 1, products: [] },
    ])
    // The example of the README. Centra doesn't describe the product 104.
    expect(
      sectionsOf(orders, { bundle, sectionProducts: [scarf, hat, shirt] }),
    ).toEqual([
      { section: toId(12), quantity: 2, products: [hat, shirt, scarf] },
      { section: toId(11), quantity: 1, products: [] },
    ])
  })
})

it('finds an ID of Centra that is a text when the other one is a number', () => {
  const answer = {
    bundle: {
      product: '501',
      bundleInfo: {
        sections: [{ section: '12', quantity: 1, products: [101, 102] }],
      },
    },
    sectionProducts: [{ product: '101' }, { product: '102' }],
  }
  const orders = saved({ id: 12, products: [102, 101] })
  expect(sectionsOf(orders, answer)[0]?.products).toEqual([
    { product: '102' },
    { product: '101' },
  ])
})

it('changes nothing of what it gets', () => {
  const orders = saved({ id: 12, products: [103, 999, 102] })
  const checkout = [{ section: '12', quantity: 1, products: [101, 102, 103] }]
  const before = structuredClone({ orders, SECTIONS, checkout })
  const ordered = orderSections(orders, 501, SECTIONS)
  orderSections(orders, 501, checkout)
  expect({ orders, SECTIONS, checkout }).toEqual(before)
  // The products are the same ones, so nothing of them is lost.
  expect(ordered[0]?.items[0]).toBe(SECTIONS[0]?.items[2])
})

describe('the plugin and the store', () => {
  it.each([
    ['nothing saved', undefined],
    ['the whole bundle', [{ id: 12, products: [103, 101, 102] }]],
    ['a new product', [{ id: 12, products: [103, 101] }]],
    ['a missing one', [{ id: 12, products: [999, 102, 998, 101, 103] }]],
    ['a new section', [{ id: 11, products: [202, 201] }]],
    ['a section that is gone', [{ id: 13, products: [102, 101] }]],
    ['a product that is saved twice', [{ id: 12, products: [102, 101, 102] }]],
    ['an empty section', [{ id: 12, products: [] }]],
  ])('have the same order with %s', (_, sections) => {
    const content = sections && saved(...sections)
    const orders = readSavedOrders(content)
    if (typeof orders !== 'object') throw new Error(orders)
    const seen = SECTIONS.map(({ id, quantity, items }) => [
      id,
      itemsOf(
        // Of a product, the plugin only looks at the ID here.
        { id, quantity, products: items as unknown as Product[] },
        orders.bundles.find((bundle) => bundle.id === 501),
      )
        .filter(({ product }) => product)
        .map((item) => item.id),
    ])
    expect(order(content, SECTIONS)).toEqual(seen)
  })
})

describe('with several fields', () => {
  const general = {
    format: 1,
    bundles: [
      { id: 501, sections: [{ id: 12, products: [102, 103, 101] }] },
      { id: 502, sections: [{ id: 13, products: [302, 301] }] },
    ],
  }
  const ITEM = { id: 501, bundle: { sections: SECTIONS } }
  /** The IDs of the first section, with the example of the README. */
  const orderWith = (first: unknown, last: unknown) =>
    orderWithFields(first, last, ITEM)[0]?.items.map(({ id }) => id)

  it('one that doesn’t have the bundle changes nothing', () => {
    const other = { format: 1, bundles: [general.bundles[1]] }
    expect(orderWith(general, other)).toEqual([102, 103, 101])
    expect(orderWith(general, undefined)).toEqual([102, 103, 101])
    expect(orderWith(other, general)).toEqual([102, 103, 101])
  })

  it('the last one that has it wins, and the rest follows as before it', () => {
    const last = saved({ id: 12, products: [101] })
    expect(orderWith(general, last)).toEqual([101, 102, 103])
    expect(orderWith(last, general)).toEqual([102, 103, 101])
  })

  it('a product that isn’t a bundle has no sections', () => {
    const item = { id: 501, bundle: null }
    expect(orderWithFields(general, general, item)).toEqual([])
  })
})
