// The proxy of a store that is still on the Checkout API (`CENTRA_API=checkout`).
import { afterEach, describe, expect, test, vi } from 'vitest'
import { answerCheckout } from '../../sb-centra-client/test/checkout-server.ts'
import { CENTRA_TOKEN, start } from '../test/world.ts'

afterEach(() => vi.unstubAllGlobals())

const env = {
  CENTRA_API: 'checkout',
  CENTRA_ENDPOINT: 'https://centra.example.com/api/checkout',
}

const startCheckout = (
  centra: (request: Request) => Promise<Response> = answerCheckout,
) => start({ env, centra })

test.each([
  '/v1/products?search=shirt&include=brand,collection,category&priceList=9',
  '/v1/products?ids=102,999,101',
  '/v1/products?categories=3&limit=2',
  '/v1/products?categories=3,999',
  '/v1/products?collections=999',
  '/v1/bundles/501',
  '/v1/categories?limit=2',
  '/v1/brands?ids=5,999',
  '/v1/collections?page=2',
])('answers the same as with the Storefront API: %s', async (path) => {
  const answers = []
  // One after the other, because each one takes the place of the network.
  for (const startProxy of [() => start(), () => startCheckout()]) {
    const response = await startProxy().get(path)
    expect(response.status).toBe(200)
    answers.push(await response.json())
  }

  expect(answers[1]).toEqual(answers[0])
})

test('attributes are refused, and the health says that they are not supported', async () => {
  const { get, asked } = startCheckout()

  const response = await get('/v1/products?attributes=care')

  expect(response.status).toBe(501)
  expect(await response.json()).toMatchObject({
    error: { code: 'unsupported', features: ['attributes'] },
  })
  expect(asked.centra).toEqual([])

  expect(await (await get('/v1/health')).json()).toEqual({
    ok: true,
    problems: [],
    supports: {
      bundles: true,
      brands: true,
      collections: true,
      productMarkets: true,
      attributes: false,
      prices: true,
    },
  })
})

test('a filter that the store does not have is unsupported, and the health is right', async () => {
  const { get } = startCheckout((request) =>
    answerCheckout(request, { filters: ['categories', 'collections'] }),
  )

  const response = await get('/v1/products?brands=5&collections=7')

  expect(response.status).toBe(501)
  expect(await response.json()).toMatchObject({
    error: { code: 'unsupported', filters: ['brands'] },
  })
  expect((await get('/v1/health')).status).toBe(200)
})

test('the health says that a language is wrong, and the routes answer without it', async () => {
  const { get } = start({
    env: { ...env, CENTRA_LANGUAGE: 'zz' },
    centra: answerCheckout,
  })

  const health = await get('/v1/health')

  expect(health.status).toBe(503)
  expect(await health.json()).toMatchObject({
    problems: [{ variable: 'CENTRA_LANGUAGE', problem: 'wrong' }],
  })
  for (const path of ['/v1/products', '/v1/bundles/501', '/v1/categories']) {
    expect((await get(path)).status).toBe(200)
  }
})

test('the health does not say that the shared secret is wrong when Centra refuses something else', async () => {
  const response = await startCheckout(async () =>
    Response.json({ errors: { market: 'invalid' } }, { status: 406 }),
  ).get('/v1/health')

  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({
    problems: [{ variable: 'CENTRA_TOKEN', problem: 'unconfirmed' }],
  })
})

describe('when Centra does not accept the shared secret and repeats it', () => {
  const refuse = async () =>
    Response.json({ errors: { [CENTRA_TOKEN]: CENTRA_TOKEN } }, { status: 401 })

  test.each([
    ['/v1/products', 502],
    ['/v1/bundles/501', 502],
    ['/v1/health', 503],
  ])('%s does not show it', async (path, status) => {
    const response = await startCheckout(refuse).get(path)

    expect(response.status).toBe(status)
    expect(
      JSON.stringify([...response.headers]) + (await response.text()),
    ).not.toContain(CENTRA_TOKEN)
  })

  test('the health says which variable is wrong', async () => {
    const response = await startCheckout(refuse).get('/v1/health')

    expect(await response.json()).toMatchObject({
      problems: [{ variable: 'CENTRA_TOKEN', problem: 'wrong' }],
    })
  })
})
