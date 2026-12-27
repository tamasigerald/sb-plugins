// The requests that stores copy from the README, against the invented Centra of
// `sb-centra-client`. It runs the query with Centra's schema, and refuses the
// paths and the fields that Centra doesn't have.
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { answerCheckout } from '../../../packages/sb-centra-client/test/checkout-server'
import { answerStorefront } from '../../../packages/sb-centra-client/test/storefront-server'
import { readLook } from '../store/look'
import * as checkout from '../store/look-checkout'
import * as storefront from '../store/look-storefront'
import { StoreLook } from '../store/store-look'
import { LOOK } from './open'

const URL = 'https://example.com/api/checkout'

const post = (url: string, body: object) =>
  new Request(url, { method: 'POST', body: JSON.stringify(body) })

type Product = { id: number | string; name: string; uri: string }
type Store<Request> = {
  sent: object[]
  request: Request
  read: (saved: unknown) => Promise<Product[]>
}

/** What a store has: a client of its API. It keeps what it sends. */
const createStorefront = (): Store<storefront.Request> => {
  const sent: object[] = []
  const request: storefront.Request = async (query, variables) => {
    sent.push(variables)
    const answer = await answerStorefront(post(URL, { query, variables }), {
      mode: 'SESSION',
    })
    const { data, errors } = await answer.json()
    if (errors) throw new Error(JSON.stringify(errors))
    return data
  }
  const read = (saved: unknown) => storefront.readProducts(saved, request)
  return { sent, request, read }
}

const createCheckout = (): Store<checkout.Request> => {
  const sent: object[] = []
  const request: checkout.Request = async (path, body) => {
    sent.push(body)
    const answer = await answerCheckout(post(`${URL}/${path}`, body))
    const { errors, ...fields } = await answer.json()
    if (errors) throw new Error(JSON.stringify(errors))
    return fields
  }
  const read = (saved: unknown) => checkout.readProducts(saved, request)
  return { sent, request, read }
}

const withProducts = (ids: number[]) => ({
  ...LOOK,
  products: ids.map((id) => ({ id })),
  points: [],
})

describe.each([
  ['Storefront', createStorefront],
  ['Checkout', createCheckout],
])('the request of the %s API', (_, create) => {
  it('gives the products of the look and of its points', async () => {
    const { read, sent } = create()
    const saved = { ...LOOK, products: [{ id: 999 }, ...LOOK.products] }
    const look = readLook(saved, await read(saved))
    const idsOf = (products: { id: number | string }[]) =>
      products.map(({ id }) => Number(id))
    expect(idsOf(look?.products ?? [])).toEqual([101, 102, 501])
    expect(look?.points.map(({ products }) => idsOf(products))).toEqual([
      [102, 101],
      [101],
    ])
    for (const product of look?.products ?? []) {
      expect(product).toMatchObject({
        name: expect.any(String),
        uri: expect.any(String),
      })
    }
    expect(sent).toHaveLength(1)
  })

  it('gives more products than Centra gives at once', async () => {
    const { read } = create()
    const ids = Array.from({ length: 90 }, (_, at) => 1090 - at)
    const saved = withProducts(ids)
    const look = readLook(saved, await read(saved))
    expect(look?.products.map(({ id }) => Number(id))).toEqual(ids)
  })

  // Centra answers a list without IDs with everything it has.
  it.each([
    ['nothing saved', undefined],
    ['no products', withProducts([])],
    ['a newer format', { ...LOOK, format: 2 }],
  ])('isn’t sent with %s', async (_, saved) => {
    const { read, sent } = create()
    expect(await read(saved)).toEqual([])
    expect(sent).toEqual([])
  })
})

it('an answer without products gives none', async () => {
  const saved = withProducts([101])
  for (const displayItems of [null, { list: null }]) {
    const request = async () => ({ displayItems })
    expect(await storefront.readProducts(saved, request)).toEqual([])
  }
  expect(await checkout.readProducts(saved, async () => ({}))).toEqual([])
})

it('each API is asked for as many products as it can give', async () => {
  const ids = Array.from({ length: 90 }, (_, at) => 1001 + at)
  const inStorefront = createStorefront()
  await inStorefront.read(withProducts(ids))
  expect(inStorefront.sent).toEqual([
    { ids: ids.slice(0, 40), limit: 40 },
    { ids: ids.slice(40, 80), limit: 40 },
    { ids: ids.slice(80), limit: 40 },
  ])
  const inCheckout = createCheckout()
  await inCheckout.read(withProducts(ids))
  expect(inCheckout.sent).toEqual([{ products: ids, limit: 90 }])
})

describe('the example in React', () => {
  it.each([
    ['list', ['Shop the look']],
    ['points', ['1: Example trousers, Example shirt', '2: Example shirt']],
  ])(
    'shows the view %s, and asks for the products once',
    async (view, names) => {
      const { request, sent } = createStorefront()
      const saved = { ...LOOK, view }
      render(await StoreLook({ saved, alt: 'A table', request }))
      expect(screen.getByRole('img', { name: 'A table' })).toHaveAttribute(
        'src',
        LOOK.image.filename,
      )
      const buttons = screen
        .getAllByRole('button')
        .filter((one) => one.getAttribute('popovertargetaction') !== 'hide')
      expect(
        buttons.map((one) => one.getAttribute('aria-label') ?? one.textContent),
      ).toEqual(names)
      expect(sent).toEqual([{ ids: [101, 102, 501], limit: 40 }])
    },
  )

  it.each([
    ['/f/1001/1200x800/abc/table.jpg', '1200', '800'],
    ['/g/12/600x1200/abc/table.png', '600', '1200'],
    // An SVG has none.
    ['/f/1001/x/abc/table.svg', null, null],
    ['/f/1001/0x0/abc/table.svg', null, null],
    ['/f/1001/600x0/abc/table.svg', null, null],
    ['/f/1001/0x600/abc/table.svg', null, null],
  ])('gives the image the size in %s', async (path, width, height) => {
    const { request } = createStorefront()
    const image = { id: 9, filename: `https://a.storyblok.com${path}` }
    render(await StoreLook({ saved: { ...LOOK, image }, alt: 'A', request }))
    const shown = screen.getByRole('img')
    expect(shown.getAttribute('width')).toBe(width)
    expect(shown.getAttribute('height')).toBe(height)
  })

  it('shows nothing without a look', async () => {
    const { request, sent } = createStorefront()
    expect(await StoreLook({ saved: undefined, alt: '', request })).toBeNull()
    expect(sent).toEqual([])
  })
})
