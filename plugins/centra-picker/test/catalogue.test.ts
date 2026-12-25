import {
  type Question,
  readCatalogue,
  readLeftItems,
  type Supports,
  withCopies,
} from 'ui/lib/catalogue'
import type { ItemType } from 'ui/lib/item-types'
import { type AskProxy, ProxyFailure } from 'ui/lib/proxy'
import { describe, expect, it } from 'vitest'

const CHAIR = {
  id: 101,
  name: 'Chair',
  variant: 'Oat',
  productNumber: 'CH-1',
  uri: 'chair',
  picture: null,
}
const NOTHING_MORE = { show: [], priceList: undefined }

/** Asks a proxy that gives these items, and keeps each path that it was asked. */
const read = async (
  type: ItemType,
  items: unknown,
  { supports, ...question }: Partial<Question> & { supports?: Supports } = {},
  refuses: (query: URLSearchParams) => boolean = () => false,
) => {
  const asked: URLSearchParams[] = []
  const ask: AskProxy = async (path) => {
    if (path === 'health') return { ok: true, supports }
    const query = new URLSearchParams(path.split('?')[1])
    asked.push(query)
    if (refuses(query)) throw new ProxyFailure('unsupported')
    return { items }
  }
  const answer = await readCatalogue(ask, {
    type,
    ids: [101],
    ...NOTHING_MORE,
    ...question,
  })
  return { ...answer, asked }
}

describe('an item of the proxy', () => {
  it('has a picture and its product number in the place of a variant', async () => {
    const picture = { url: 'https://example.com/chair.png', alt: null }
    const { items } = await read('product', [
      { ...CHAIR, variant: null, picture },
    ])
    expect(items['product/101']).toMatchObject({
      label: 'Chair, CH-1',
      picture: picture.url,
    })
  })

  it('is sold everywhere, as far as anyone knows, when it says nothing of markets', async () => {
    const { items, problem } = await read('product', [CHAIR])
    expect(problem).toBeUndefined()
    expect(items['product/101']).toMatchObject({
      label: 'Chair, Oat',
      notSoldIn: [],
    })
  })

  it('has only what its type has', async () => {
    const { items } = await read('brand', [CHAIR])
    expect(items['brand/101']).toEqual({
      name: 'Chair',
      label: 'Chair',
      notSoldIn: [],
      copies: { uri: 'chair', name: 'Chair' },
    })
  })

  it('can have the highest ID that Centra gives', async () => {
    const id = 2 ** 31 - 1
    const { items } = await read('brand', [{ ...CHAIR, id }], { ids: [id] })
    expect(items[`brand/${id}`]).toMatchObject({ name: 'Chair' })
  })

  it.each<[string, ItemType, unknown]>([
    ['a product without a name', 'product', [{ ...CHAIR, name: null }]],
    ['one without its number', 'product', [{ ...CHAIR, productNumber: 5 }]],
    ['one without a URI', 'product', [{ ...CHAIR, uri: undefined }]],
    ['a brand without a URI', 'brand', [{ id: 101, name: 'Chair' }]],
    ['a brand without a name', 'brand', [{ id: 101, uri: 'chair' }]],
    [
      'a category with an empty path',
      'category',
      [{ id: 101, name: [], uri: '' }],
    ],
    [
      'a path that isn’t of texts',
      'category',
      [{ id: 101, name: [5], uri: '' }],
    ],
    [
      'a path that isn’t a list',
      'category',
      [{ id: 101, name: { length: 1 }, uri: '' }],
    ],
    ['one without an ID', 'product', [{ ...CHAIR, id: undefined }]],
    ['no list', 'product', 'chairs'],
  ])('isn’t %s, which another site gave', async (_, type, items) => {
    expect(await read(type, items)).toMatchObject({ items: {}, problem: 'url' })
  })

  it('isn’t what another site gives when no ID can exist', async () => {
    const ids = [2 ** 31]
    expect(await read('brand', undefined, { ids })).toMatchObject({
      problem: 'url',
    })
    expect(await read('brand', [], { ids })).toMatchObject({
      items: { [`brand/${2 ** 31}`]: null },
    })
  })
})

describe('what the connection doesn’t have', () => {
  const show = ['brand', 'collection', 'category', 'toString']
  const readAll = (
    supports: Supports | undefined,
    type: ItemType = 'product',
  ) =>
    read(
      type,
      [CHAIR],
      { show, priceList: 9, supports },
      (query) => query.has('include') && query.get('priceList') === '9',
    )

  it.each<[keyof Supports, object]>([
    ['brands', { include: 'collection,category' }],
    ['collections', { include: 'brand,category' }],
    ['attributes', { attributes: null }],
    ['prices', { priceList: null }],
  ])('is left out of the details: %s', async (feature, changes) => {
    const { asked } = await readAll({ [feature]: false })
    const { include, attributes, priceList } = Object.fromEntries(
      ['include', 'attributes', 'priceList'].map((name) => [
        name,
        asked[1]?.get(name),
      ]),
    )
    expect(asked).toHaveLength(2)
    expect({ include, attributes, priceList }).toEqual({
      include: 'brand,collection,category',
      attributes: 'toString',
      priceList: '9',
      ...changes,
    })
  })

  it('is unknown when the health says nothing that can be read', async () => {
    const { supports, items } = await read('category', [CHAIR], {
      supports: null as never,
    })
    expect(supports).toBeUndefined()
    expect(items['category/101']).toMatchObject({ name: 'Chair' })
  })

  it('is said by the items of a type, more than by the health', async () => {
    const health = { brands: true, prices: false }
    const refused = await read('brand', [], { supports: health }, () => true)
    expect(refused.supports).toEqual({ brands: false, prices: false })
    const missing = await read('brand', [], { supports: { brands: false } })
    expect(missing.supports).toEqual({ brands: true })
  })

  it.each([
    ['nothing', []],
    ['an ID that Centra can’t have', [2 ** 31]],
  ])('isn’t said by asking for %s', async (_, ids) => {
    const supports = { brands: false }
    const answered = await read('brand', [], { supports, ids })
    expect(answered.supports).toEqual(supports)
    const refused = await read('brand', [], { ids }, () => true)
    expect(refused).toMatchObject({ supports: undefined, problem: 'failed' })
  })

  it('is every detail when nobody could tell which one it is', async () => {
    const { asked, items, problem } = await readAll(undefined)
    expect(asked.map(String)).toEqual([
      'include=brand%2Ccollection%2Ccategory&attributes=toString&priceList=9&ids=101',
      'ids=101',
    ])
    expect(items['product/101']).toMatchObject({ detail: 'Oat, CH-1' })
    expect(problem).toBeUndefined()
  })

  it('is never the products, whatever the proxy says', async () => {
    const { problem } = await read('product', [], {}, () => true)
    expect(problem).toBe('failed')
  })

  it('isn’t asked for again when it is the type, or for another problem', async () => {
    const supports = { brands: false }
    const brand = await read('brand', [], { supports }, () => true)
    expect(brand).toMatchObject({ supports, problem: undefined })
    expect(brand.asked).toHaveLength(1)
    const other = await read('product', undefined, { supports })
    expect(other).toMatchObject({ supports, problem: 'url' })
    expect(other.asked).toHaveLength(1)
  })
})

describe('the items that the page before left', () => {
  const SHOWN = { name: 'A', label: 'A', notSoldIn: ['Outlet'], copies: {} }

  it.each([
    ['nothing', {}],
    ['a missing one', { 'brand/1': null }],
    ['one with a name', { 'brand/1': SHOWN }],
    [
      'one with everything',
      {
        'product/1': {
          ...SHOWN,
          detail: 'B',
          picture: 'C',
          price: 'D',
          copies: { uri: 'a' },
        },
      },
    ],
  ])('can be %s', (_, items) => {
    expect(readLeftItems(items)).toEqual(items)
  })

  it.each([
    ['nothing', null],
    ['a text', ''],
    ['one that is a text', { 'brand/1': 'A' }],
    ['a name that isn’t a text', { 'brand/1': { ...SHOWN, name: 5 } }],
    ['a label that isn’t', { 'brand/1': { ...SHOWN, label: 5 } }],
    ['a detail that isn’t', { 'brand/1': { ...SHOWN, detail: {} } }],
    ['a picture that isn’t', { 'brand/1': { ...SHOWN, picture: {} } }],
    ['a price that isn’t', { 'brand/1': { ...SHOWN, price: {} } }],
    ['markets that aren’t a list', { 'brand/1': { ...SHOWN, notSoldIn: 'A' } }],
    [
      'a market that isn’t a text',
      { 'brand/1': { ...SHOWN, notSoldIn: [{}] } },
    ],
    ['a copy that isn’t', { 'brand/1': { ...SHOWN, copies: { uri: 5 } } }],
  ])('can’t be %s', (_, items) => {
    expect(readLeftItems(items)).toBeUndefined()
  })
})

it('copies nothing that neither Centra nor the story has', () => {
  const selection = { type: 'brand' as const, items: [{ id: 1, uri: 'a' }] }
  expect(withCopies(selection, ['uri', 'name'], () => null)).toStrictEqual([
    { id: 1, uri: 'a' },
  ])
})
