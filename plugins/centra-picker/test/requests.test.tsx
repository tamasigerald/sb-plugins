// The requests that stores copy from the README, against the invented Centra of
// `sb-centra-client`. It runs the queries with Centra's schema, and refuses the
// paths and the fields that Centra doesn't have.
import { render, screen } from '@testing-library/react'
import { TYPES } from 'ui/lib/item-types'
import { describe, expect, it } from 'vitest'
import { answerCheckout } from '../../../packages/sb-centra-client/test/checkout-server'
import { answerStorefront } from '../../../packages/sb-centra-client/test/storefront-server'
import type { Type } from '../store/picked-items'
import { PickedProducts } from '../store/picked-products'
import * as checkout from '../store/requests-checkout'
import * as storefront from '../store/requests-storefront'
import { SavedLinks } from '../store/saved-links'

const URL = 'https://example.com/api/checkout'

const saved = (type: Type, ids: number[]) => ({
  format: 1,
  type,
  items: ids.map((id) => ({ id })),
})

/** What a store has: a client of its API. It keeps what it sends. */
const createStorefront = () => {
  const sent: Record<string, unknown>[] = []
  const request = async (query: string, variables: object) => {
    sent.push({ ...variables })
    const body = JSON.stringify({ query, variables })
    const answer = await answerStorefront(
      new Request(URL, { method: 'POST', body }),
      { mode: 'SESSION' },
    )
    const { data, errors } = await answer.json()
    if (errors) throw new Error(JSON.stringify(errors))
    return data
  }
  const read = (selection: unknown, type: Type) =>
    storefront.readPicked(selection, type, request)
  return { sent, request, read }
}

const createCheckout = () => {
  const sent: string[] = []
  const request = async (path: string, body?: object) => {
    sent.push(path)
    const answer = await answerCheckout(
      new Request(`${URL}/${path}`, {
        method: body ? 'POST' : 'GET',
        body: body && JSON.stringify(body),
      }),
    )
    const { errors, ...fields } = await answer.json()
    if (errors) throw new Error(JSON.stringify(errors))
    return fields
  }
  const read = (selection: unknown, type: Type) =>
    checkout.readPicked(selection, type, request)
  return { sent, read }
}

/** Its IDs exist in every type. The first one is missing in all of them. */
const PICKED: Record<Type, number[]> = {
  product: [999, 1250, 101, 502, 1001],
  category: [999, 120, 3, 1, 45],
  brand: [999, 230, 5, 1, 150],
  collection: [999, 110, 7, 1, 45],
}

describe.each([
  ['Storefront', createStorefront],
  ['Checkout', createCheckout],
])('the requests of the %s API', (_, create) => {
  it.each(TYPES)(
    'read every picked %s, in the editor’s order',
    async (type) => {
      const { read } = create()
      const items = await read(saved(type, PICKED[type]), type)
      const ids = items.map((item) => Object(item).id ?? Object(item)[type])
      expect(ids.map(Number)).toEqual(PICKED[type].slice(1))
      for (const item of items) {
        expect(item).toMatchObject({
          name: expect.anything(),
          uri: expect.any(String),
        })
      }
    },
  )

  it('read more products than Centra gives at once', async () => {
    const { read } = create()
    const ids = Array.from({ length: 250 }, (_, at) => 1250 - at)
    const items = await read(saved('product', ids), 'product')
    expect(
      items.map((item) => Object(item).id ?? Object(item).product),
    ).toEqual(create === createStorefront ? ids : ids.map(String))
  })

  // Centra answers a list without IDs with everything it has.
  it.each(TYPES)('aren’t sent when no %s is picked', async (type) => {
    const { read, sent } = create()
    const other = type === 'brand' ? 'product' : 'brand'
    for (const selection of [
      undefined,
      '',
      saved(type, []),
      saved(other, [101]),
      { ...saved(type, [101]), format: 2 },
      { ...saved(type, [101]), items: [{ id: '101' }] },
    ]) {
      expect(await read(selection, type)).toEqual([])
    }
    expect(sent).toEqual([])
  })
})

it('a request of the Storefront API asks for 40 items at most', async () => {
  const { read, sent } = createStorefront()
  const ids = Array.from({ length: 90 }, (_, at) => 1001 + at)
  await read(saved('product', ids), 'product')
  expect(sent).toEqual([
    { ids: ids.slice(0, 40), limit: 40 },
    { ids: ids.slice(40, 80), limit: 40 },
    { ids: ids.slice(80), limit: 40 },
  ])
})

it('a request of the Checkout API asks for all the products at once', async () => {
  const sent: unknown[] = []
  const ids = Array.from({ length: 250 }, (_, at) => 1001 + at)
  await checkout.readPicked(
    saved('product', ids),
    'product',
    async <Answer,>(path: string, body?: object) => {
      sent.push([path, body])
      return { products: [] } as Answer
    },
  )
  expect(sent).toEqual([['products', { products: ids, limit: 250 }]])
})

it('the React example shows the products in the editor’s order', async () => {
  const { request } = createStorefront()
  const show = async (selection: unknown) =>
    render(await PickedProducts({ selection, request }))
  const { unmount } = await show(saved('product', [102, 999, 101]))
  const links = screen.getAllByRole('link')
  expect(links.map(({ textContent }) => textContent)).toEqual([
    'Example trousers',
    'Example shirt',
  ])
  expect(links[1]).toHaveAttribute('href', '/example-shirt-blue')
  unmount()

  const { container } = await show(undefined)
  expect(container).toBeEmptyDOMElement()
})

it('the links of the saved URIs need no request, and skip what has none', () => {
  const items = [
    { id: 7, uri: 'women/shoes', name: 'Shoes' },
    { id: 8 },
    { id: 9, uri: 'sale', name: 'Sale' },
  ]
  render(<SavedLinks selection={{ format: 1, type: 'category', items }} />)
  const links = screen.getAllByRole('link')
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/women/shoes',
    '/sale',
  ])
  expect(links.map(({ textContent }) => textContent)).toEqual(['Shoes', 'Sale'])
})
