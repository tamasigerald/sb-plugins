import type { Catalogue } from 'sb-centra-client'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { answerCentra, codeOf, EDITOR, env, start } from '../test/world.ts'
import { createHandler } from './handler.ts'

afterEach(() => vi.unstubAllGlobals())

type Item = { id: number; name: string } & Record<string, unknown>
type Body = {
  items: Item[]
  missing?: number[]
  sections?: { id: number; products: Item[] }[]
} & Record<string, unknown>

const read = async (
  path: string,
  options: Parameters<typeof start>[0] = {},
) => {
  const response = await start(options).get(path)
  expect(response.status).toBe(200)
  expect(response.headers.get('Content-Type')).toBe('application/json')
  return (await response.json()) as Body
}

const idsOf = ({ items }: Body) => items.map(({ id }) => id)

describe('a list', () => {
  test.each([
    ['products', 254, 501],
    ['categories', 120, 1],
    ['brands', 230, 1],
    ['collections', 110, 1],
  ])('of %s comes page by page', async (type, total, first) => {
    const page = await read(`/v1/${type}`)
    expect(page).toMatchObject({ page: 1, total })
    expect(idsOf(page)[0]).toBe(first)
    expect(page.items).toHaveLength(20)

    const second = await read(`/v1/${type}?page=2&limit=100`)
    expect(second).toMatchObject({ page: 2, total })
    expect(second.items).toHaveLength(Math.min(100, total - 100))
  })

  test.each([
    ['products', '102,999,101', [102, 101]],
    ['categories', '3,999,1', [3, 1]],
    ['brands', '230,999,5', [230, 5]],
    ['collections', '7,999,2', [7, 2]],
  ])('of %s by ID says which ones are missing', async (type, ids, found) => {
    const answer = await read(`/v1/${type}?ids=${ids}`)

    expect(idsOf(answer)).toEqual(found)
    expect(answer.missing).toEqual([999])
  })

  test('of products can be searched and filtered', async () => {
    expect(idsOf(await read('/v1/products?search=shirt'))).toEqual([101])
    expect(idsOf(await read('/v1/products?search=%20'))).toHaveLength(20)
    expect(idsOf(await read('/v1/products?categories=3'))).toEqual([
      501, 101, 102,
    ])
    expect(idsOf(await read('/v1/products?brands=5,6'))).toEqual([101, 102])
    expect(idsOf(await read('/v1/products?collections=7&brands=5'))).toEqual([
      101,
    ])
  })
})

describe('a product', () => {
  test('says in which markets it is hidden, and nothing that was not asked for', async () => {
    const { items } = await read('/v1/products?ids=101')

    expect(items).toEqual([
      {
        id: 101,
        name: 'Example shirt',
        variant: 'Blue',
        productNumber: 'EX-101',
        uri: 'example-shirt-blue',
        picture: { url: 'https://example.com/shirt.jpg', alt: 'A blue shirt' },
        hiddenInMarkets: [
          { id: 2, name: 'South' },
          { id: 3, name: 'Outlet' },
        ],
        bundleType: null,
      },
    ])
  })

  test.each(['/v1/products?search=shirt', '/v1/products?ids=101'])(
    'of %s has more data when it is asked for',
    async (path) => {
      const { items } = await read(
        `${path}&include=brand,collection,category&attributes=swatch&priceList=9`,
      )

      expect(items[0]).toMatchObject({
        brand: { id: 5 },
        collection: { id: 7 },
        category: { id: 3, name: ['Women', 'Shirts'] },
        attributes: [{ name: 'swatch' }],
        price: { value: 10, currency: 'EUR' },
      })
    },
  )

  test('has only the attributes that were asked for and that Centra gives', async () => {
    const { items } = await read(
      '/v1/products?ids=101&attributes=care,not_exposed',
    )

    expect(items[0]?.attributes).toEqual([
      { name: 'care', elements: [{ key: 'text', value: 'Wash cold' }] },
    ])
  })
})

describe('a bundle', () => {
  test('has its sections and their products, with what is asked for', async () => {
    const bundle = await read('/v1/bundles/501?include=category&priceList=9')

    expect(bundle).toMatchObject({
      id: 501,
      bundleType: 'flexible',
      category: { id: 3 },
    })
    expect(
      bundle.sections?.map(({ id, products }) => [
        id,
        products.map((product) => product.id),
      ]),
    ).toEqual([
      [12, [103, 102, 101]],
      [11, []],
    ])
    expect(bundle.sections?.[0]?.products[2]).toMatchObject({
      category: { id: 3 },
      price: { value: 10 },
    })
  })

  test.each([
    ['that does not exist', 999],
    ['that is another product', 101],
  ])('%s is not found', async (_, id) => {
    const response = await start().get(`/v1/bundles/${id}`)

    expect(response.status).toBe(404)
    expect(await codeOf(response)).toBe('bundle_not_found')
  })
})

describe('the settings', () => {
  const EVERY_ROUTE = [
    '/v1/products?limit=100',
    '/v1/products?ids=101,102',
    '/v1/bundles/501',
    '/v1/categories',
    '/v1/categories?ids=3',
    '/v1/brands',
    '/v1/brands?ids=5',
    '/v1/collections',
    '/v1/collections?ids=7',
  ]

  test.each([...EVERY_ROUTE, ...EVERY_ROUTE.map((path) => `/qa${path}`)])(
    'limit %s to the markets of CENTRA_MARKETS',
    async (path) => {
      const { get, asked } = start({ env: { CENTRA_MARKETS: '2, 3' } })

      expect((await get(path)).status).toBe(200)
      for (const request of asked.centra) {
        expect(await request.json()).toMatchObject({
          variables: { market: [2, 3] },
        })
      }
      expect(asked.centra.length).toBeGreaterThan(0)
    },
  )

  test('leave out the products of other markets, inside a bundle too', async () => {
    const options = { env: { CENTRA_MARKETS: '2' } }

    expect((await read('/v1/products?ids=101,102', options)).missing).toEqual([
      101,
    ])
    const bundle = await read('/v1/bundles/501', options)
    expect(bundle.sections?.[0]?.products.map(({ id }) => id)).toEqual([102])
  })

  test.each(['market=1', 'markets=1', 'CENTRA_MARKETS=1'])(
    'about markets cannot be changed with %s',
    async (parameter) => {
      const { get, asked } = start({ env: { CENTRA_MARKETS: '2' } })

      const response = await get(`/v1/products?${parameter}`)

      expect(response.status).toBe(400)
      expect(await codeOf(response)).toBe('unknown_parameter')
      expect(asked.centra).toEqual([])
    },
  )

  test('give the names in CENTRA_LANGUAGE', async () => {
    const options = { env: { CENTRA_LANGUAGE: 'sv' } }

    expect((await read('/v1/products?ids=101', options)).items[0]?.name).toBe(
      'Exempelskjorta',
    )
  })
})

describe('QA', () => {
  test('has the same routes under /qa/v1', async () => {
    const { get, asked } = start()

    const response = await get('/qa/v1/products?ids=101')

    expect(await response.json()).toMatchObject({
      items: [{ name: 'QA example shirt' }],
    })
    expect(asked.centra.map(({ url }) => url)).toEqual([env.QA_CENTRA_ENDPOINT])
  })

  test('without its variables says so, and production still works', async () => {
    const { get, asked } = start({
      env: { QA_CENTRA_ENDPOINT: undefined, QA_CENTRA_TOKEN: undefined },
    })

    const response = await get('/qa/v1/products')

    expect(response.status).toBe(501)
    expect(await response.json()).toEqual({
      error: {
        code: 'qa_not_set_up',
        message:
          "QA isn't set up in this proxy. It needs QA_CENTRA_ENDPOINT and QA_CENTRA_TOKEN",
      },
    })
    expect(asked.centra).toEqual([])
    expect((await get('/v1/products')).status).toBe(200)
  })

  test.each(['QA_CENTRA_ENDPOINT', 'QA_CENTRA_TOKEN'])(
    'without %s never uses the one of production',
    async (variable) => {
      const { get, asked } = start({ env: { [variable]: undefined } })

      const response = await get('/qa/v1/products')

      expect(response.status).toBe(500)
      expect(await response.json()).toMatchObject({
        error: { code: 'misconfigured', variables: [variable] },
      })
      expect(asked.centra).toEqual([])
    },
  )

  test('is not mentioned when production is the one without variables', async () => {
    const { get } = start({
      env: { CENTRA_ENDPOINT: undefined, CENTRA_TOKEN: undefined },
    })

    expect(await (await get('/v1/products')).json()).toMatchObject({
      error: {
        code: 'misconfigured',
        variables: ['CENTRA_ENDPOINT', 'CENTRA_TOKEN'],
      },
    })
  })

  test('says that it is not set up only to an editor', async () => {
    const { get } = start({
      env: { QA_CENTRA_ENDPOINT: undefined, QA_CENTRA_TOKEN: undefined },
    })

    expect((await get('/qa/v1/products', { token: 'unknown' })).status).toBe(
      401,
    )
  })
})

test('a wrong setting stops every route, instead of being ignored', async () => {
  for (const [variable, value] of [
    ['CENTRA_MARKETS', '1,all'],
    ['CENTRA_MARKETS', ','],
    ['CENTRA_LANGUAGE', 'Swedish, please'],
    ['CENTRA_API', 'checkout'],
    ['CENTRA_ENDPOINT', 'http://centra.example.com'],
    ['CENTRA_TOKEN', ''],
  ] as const) {
    const { get, asked } = start({ env: { [variable]: value } })

    const response = await get('/v1/products')

    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({
      error: { code: 'misconfigured', variables: [variable] },
    })
    expect(asked.centra).toEqual([])
  }
})

describe('what is refused', () => {
  test.each(['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'])(
    'the method %s',
    async (method) => {
      const { get, asked } = start()

      const response = await get('/v1/products', { method })

      expect(response.status).toBe(405)
      expect(response.headers.get('Allow')).toBe('GET, OPTIONS')
      expect(await codeOf(response)).toBe('method_not_allowed')
      expect(asked).toEqual({ storyblok: [], centra: [] })
    },
  )

  test.each([
    '/',
    '/v1',
    '/v1/',
    '/v1//',
    '/v1/products//',
    '/v1/products/101',
    '/v1/bundles',
    '/v1/bundles/',
    '/v1/bundles/501/sections',
    '/v1/orders',
    '/v1/constructor',
    '/v2/products',
    '/products',
    '/qa/products',
    '/qa/qa/v1/products',
    '/prod/v1/products',
    '/V1/products',
    '//v1/products',
  ])('the path %s', async (path) => {
    const { get, asked } = start()

    const response = await get(path)

    expect(response.status).toBe(404)
    expect(await codeOf(response)).toBe('unknown_route')
    expect(asked).toEqual({ storyblok: [], centra: [] })
  })

  test.each([
    '/v1/products?query=%7Bmarkets%7D',
    '/v1/products?where=1',
    '/v1/products?Page=1',
    '/v1/products?language=sv',
    '/v1/products?ids=101&page=1',
    '/v1/products?ids=101&search=shirt',
    '/v1/products?ids=101&brands=5',
    '/v1/categories?search=shoes',
    '/v1/brands?include=category',
    '/v1/collections?priceList=9',
    '/v1/bundles/501?page=1',
    '/v1/bundles/501?ids=501',
    '/v1/products?toString=1',
    '/v1/products?__proto__=1',
  ])('a parameter that the route does not have: %s', async (path) => {
    const { get, asked } = start()

    const response = await get(path)

    expect(response.status).toBe(400)
    expect(await codeOf(response)).toBe('unknown_parameter')
    expect(asked.centra).toEqual([])
  })

  const manyIds = Array.from({ length: 101 }, (_, index) => index + 1).join(',')

  test.each([
    ['page', '/v1/products?page=0'],
    ['page', '/v1/products?page=-1'],
    ['page', '/v1/products?page=1.5'],
    ['page', '/v1/products?page=1e3'],
    ['page', '/v1/products?page=01'],
    ['page', '/v1/products?page=2147483648'],
    ['page', '/v1/products?page='],
    ['page', '/v1/products?page=1&page=2'],
    ['limit', '/v1/categories?limit=101'],
    ['limit', '/v1/brands?limit=many'],
    ['ids', '/v1/products?ids='],
    ['ids', '/v1/products?ids=101,'],
    ['ids', '/v1/products?ids=101,abc'],
    ['ids', '/v1/products?ids=101;102'],
    ['ids', '/v1/products?ids=2147483648'],
    ['ids', `/v1/products?ids=${manyIds}`],
    ['ids', '/v1/collections?ids=0'],
    ['categories', '/v1/products?categories='],
    ['brands', '/v1/products?brands=x'],
    ['collections', `/v1/products?collections=${manyIds}`],
    ['search', `/v1/products?search=${'x'.repeat(201)}`],
    ['include', '/v1/products?include=stock'],
    ['include', '/v1/products?include='],
    ['include', '/v1/products?include=toString'],
    ['attributes', '/v1/products?attributes='],
    ['attributes', '/v1/products?attributes=care%20label'],
    ['attributes', `/v1/products?attributes=${'x'.repeat(101)}`],
    ['attributes', `/v1/products?attributes=${manyIds}`],
    ['priceList', '/v1/products?priceList=all'],
    ['fresh', '/v1/products?fresh=yes'],
    ['id', '/v1/bundles/abc'],
    ['id', '/v1/bundles/0'],
    ['id', '/v1/bundles/501,502'],
    ['id', '/v1/bundles/%35%30%31'],
  ])('a wrong value of "%s": %s', async (parameter, path) => {
    const { get, asked } = start()

    const response = await get(path)

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      error: { code: 'invalid_parameter', parameter },
    })
    expect(asked.centra).toEqual([])
  })

  test('nothing is said about the parameters without a valid token', async () => {
    const { get } = start()

    expect(
      (await get('/v1/products?page=0', { token: 'unknown' })).status,
    ).toBe(401)
  })
})

test('as many IDs as Centra returns at once are accepted', async () => {
  const ids = Array.from({ length: 100 }, (_, index) => 1001 + index)

  expect(idsOf(await read(`/v1/products?ids=${ids.join(',')}`))).toEqual(ids)
})

describe('what the connection does not support', () => {
  test('is an error for a filter that the store does not have on', async () => {
    const { get } = start({
      centra: async (request) => {
        const answer = (await (await answerCentra(request)).json()) as {
          data: { displayItems: { filters: unknown[] } }
        }
        answer.data.displayItems.filters = []
        return Response.json(answer)
      },
    })

    const response = await get('/v1/products?brands=5')

    expect(response.status).toBe(501)
    expect(await response.json()).toMatchObject({
      error: { code: 'unsupported', filters: ['brands'] },
    })
  })

  // Every feature is supported by the Storefront API, so this one is invented.
  test.each([
    ['/v1/brands', ['brands']],
    ['/v1/brands?ids=5', ['brands']],
    ['/v1/collections', ['collections']],
    ['/v1/bundles/501', ['bundles']],
    ['/v1/products?brands=5', ['brands']],
    ['/v1/products?collections=7', ['collections']],
    ['/v1/products?brands=5&include=brand', ['brands']],
    ['/v1/products?include=brand,collection', ['brands', 'collections']],
    ['/v1/products?ids=101&attributes=care', ['attributes']],
    ['/v1/products?priceList=9', ['prices']],
  ])('is an error for %s', async (path, features) => {
    start()
    const proxy = createHandler({
      env,
      basePath: '',
      adapters: {
        storefront: () =>
          ({
            supports: {
              bundles: false,
              brands: false,
              collections: false,
              productMarkets: false,
              attributes: false,
              prices: false,
            },
          }) as Partial<Catalogue> as Catalogue,
      },
    })

    const response = await proxy(
      new Request(`https://proxy.example.com${path}`, {
        headers: { Authorization: `Bearer ${EDITOR}` },
      }),
    )

    expect(response.status).toBe(501)
    expect(await response.json()).toMatchObject({
      error: { code: 'unsupported', features },
    })
  })
})

describe('inside another app', () => {
  test.each(['/api/centra', '/api/centra/', 'api/centra'])(
    'it answers under the path %s, and only there',
    async (basePath) => {
      const { get } = start({ basePath })

      expect((await get('/api/centra/v1/products')).status).toBe(200)
      expect((await get('/api/centra/qa/v1/products')).status).toBe(200)
      expect((await get('/v1/products')).status).toBe(404)
      expect((await get('/api/centrav1/products')).status).toBe(404)
      expect((await get('/api/others/v1/products')).status).toBe(404)
    },
  )

  test('the path before it can look like one of its own', async () => {
    const { get } = start({ basePath: '/api/v1/qa' })

    expect((await get('/api/v1/qa/v1/products')).status).toBe(200)
    expect((await get('/api/v1/products')).status).toBe(404)
  })

  // A Next.js store with `trailingSlash` can only give it addresses like these.
  test.each([
    '/v1/products',
    '/v1/bundles/501',
    '/qa/v1/categories',
    '/v1/health',
    '/qa/v1/health',
  ])('%s has the same answer with a slash at the end', async (path) => {
    const { get } = start({ basePath: '/api/centra' })

    const response = await get(`/api/centra${path}/`)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(
      await (await get(`/api/centra${path}`)).json(),
    )
  })
})
