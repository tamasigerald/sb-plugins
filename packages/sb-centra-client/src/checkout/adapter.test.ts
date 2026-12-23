// What only the Checkout API has: what is sent to it, how it fails, and the
// answers that Centra documents in more than one shape.
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { answerCheckout } from '../../test/checkout-server.ts'
import { serve } from '../../test/network.ts'
import {
  type Catalogue,
  CatalogueError,
  type CheckoutOptions,
  createCheckoutCatalogue,
} from '../index.ts'

const TOKEN = 'invented-secret-0001'
const ENDPOINT = 'https://centra.example.com/api/checkout'

const createCatalogue = (options: Partial<CheckoutOptions> = {}) =>
  createCheckoutCatalogue({ endpoint: ENDPOINT, token: TOKEN, ...options })

const failureOf = async (answer: Promise<unknown>): Promise<CatalogueError> => {
  const error = await answer.then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(error).toBeInstanceOf(CatalogueError)
  return error as CatalogueError
}

const pathOf = (request: Request) => request.url.slice(ENDPOINT.length)

/** The bodies of the requests to a path. */
const sentTo = (requests: Request[], path: string) =>
  Promise.all(
    requests
      .filter((request) => pathOf(request) === path)
      .map((request) => request.json() as Promise<Record<string, unknown>>),
  )

/** The parts of an answer that some test changes. */
type Answered = {
  products: Record<string, unknown>[]
  filter?: unknown
  bundle: {
    bundleInfo: { sections: { section: unknown; products: unknown[] }[] }
  }
  sectionProducts: { product: string }[]
}

/** Answers as usual, after `change` has had the answer to this path. */
const serveChanged = (path: string, change: (answer: Answered) => unknown) =>
  serve(async (request) => {
    const answer = await answerCheckout(request)
    return pathOf(request) === path
      ? Response.json(change((await answer.json()) as Answered))
      : answer
  })

/** Every method, each one with a request of its own. */
const EVERY_READ: [string, (catalogue: Catalogue) => Promise<unknown>][] = [
  ['products', (catalogue) => catalogue.products()],
  ['products by ID', (catalogue) => catalogue.productsById([101])],
  ['categories', (catalogue) => catalogue.categories()],
  ['categories by ID', (catalogue) => catalogue.categoriesById([3])],
  ['brands', (catalogue) => catalogue.brands()],
  ['brands by ID', (catalogue) => catalogue.brandsById([5])],
  ['collections', (catalogue) => catalogue.collections()],
  ['collections by ID', (catalogue) => catalogue.collectionsById([7])],
  ['a bundle', (catalogue) => catalogue.bundle(501)],
  ['the settings', (catalogue) => catalogue.unknownSettings()],
]

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('says that it cannot return attributes, so they can be hidden', () => {
  expect(createCatalogue().supports).toEqual({
    bundles: true,
    brands: true,
    collections: true,
    productMarkets: true,
    attributes: false,
    prices: true,
  })
})

describe('what is sent', () => {
  let requests: Request[]
  beforeEach(() => {
    requests = serve(answerCheckout)
  })

  test('has the shared secret in its header and nowhere else, whatever is read', async () => {
    const catalogue = createCatalogue({ markets: [1, 2], language: 'sv' })

    for (const [, read] of EVERY_READ) await read(catalogue)

    expect(requests.length).toBeGreaterThan(EVERY_READ.length)
    for (const request of requests) {
      expect(request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
      expect(request.url).not.toContain(TOKEN)
      expect(await request.text()).not.toContain(TOKEN)
    }
  })

  test('is never answered from a cache, nor sent to another address, and creates no session', async () => {
    await createCatalogue().products()

    for (const request of requests) {
      expect(request.cache).toBe('no-store')
      expect(request.redirect).toBe('manual')
      expect(request.headers.get('API-token')).toBe('none')
    }
  })

  test.each([ENDPOINT, `${ENDPOINT}/`])(
    'goes to the paths of %s',
    async (endpoint) => {
      await createCatalogue({ endpoint }).bundle(501)

      expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
        `GET ${ENDPOINT}/markets`,
        `POST ${ENDPOINT}/bundles/501`,
      ])
    },
  )

  test('for products asks for an order, every market and every price list', async () => {
    const catalogue = createCatalogue()

    await catalogue.products({ page: 3, limit: 50, search: ' shirt ' })
    await catalogue.productsById([102, 101])

    const every = {
      market: 'all',
      pricelist: 'all',
      relatedProducts: 'skip',
      sortOrder: [
        { field: 'createdAt', order: 'desc' },
        { field: 'uri', order: 'asc' },
      ],
    }
    expect(await sentTo(requests, '/products')).toEqual([
      { ...every, limit: 50, skipFirst: 100, search: 'shirt' },
      { ...every, limit: 100, skipFirst: 0, products: [102, 101] },
    ])
  })

  test('has no empty search and no empty language', async () => {
    const catalogue = createCatalogue({ language: '' })

    await catalogue.products({ search: ' ' })
    await catalogue.categories()

    const [products] = await sentTo(requests, '/products')
    expect(products).not.toHaveProperty('search')
    expect(await sentTo(requests, '/categories')).toEqual([{}])
  })

  test('for the settings is nothing when there are none', async () => {
    await createCatalogue().unknownSettings()
    expect(requests).toHaveLength(0)

    await createCatalogue({ markets: [1] }).unknownSettings()
    await createCatalogue({ language: 'sv' }).unknownSettings()
    expect(requests.map(pathOf)).toEqual(['/markets', '/languages'])
  })

  test('for a bundle asks for its products and every market, also when only one can be read', async () => {
    await createCatalogue({ markets: [2] }).bundle(501)

    expect(await sentTo(requests, '/bundles/501')).toEqual([
      { market: 'all', pricelist: 'all', includeSectionProducts: true },
    ])
  })

  test('for categories never asks for the market "all", which Centra refuses', async () => {
    await createCatalogue().categories()
    await createCatalogue({ markets: [1, 3] }).categories()

    expect(await sentTo(requests, '/categories')).toEqual([
      {},
      { market: 1 },
      { market: 3 },
    ])
  })

  test('asks only for the page when there is one market, and for the whole list when there are several', async () => {
    const markets = [2]
    const one = createCatalogue({ markets })
    markets.push(1)

    await one.products()
    expect(await sentTo(requests, '/products')).toMatchObject([
      { market: 2, limit: 20 },
    ])

    requests.length = 0
    await createCatalogue({ markets: [1, 2] }).products()
    expect(await sentTo(requests, '/products')).toMatchObject([
      { market: 'all', limit: 100, skipFirst: 0 },
      { market: 'all', limit: 100, skipFirst: 100 },
      { market: 'all', limit: 100, skipFirst: 200 },
    ])
  })

  test('has at most 100 IDs in each request', async () => {
    const ids = Array.from({ length: 250 }, (_, index) => 1001 + index)

    await createCatalogue().productsById(ids)

    const sent = await sentTo(requests, '/products')
    expect(sent.map(({ products }) => (products as number[]).length)).toEqual([
      100, 100, 50,
    ])
  })

  test('asks for the names in the chosen language', async () => {
    const catalogue = createCatalogue({ language: 'sv' })

    const { items } = await catalogue.productsById([101])
    const bundle = await catalogue.bundle(501)
    await catalogue.categories()

    expect(await sentTo(requests, '/categories')).toEqual([{ language: 'sv' }])
    expect(items[0]?.name).toBe('Exempelskjorta')
    expect(bundle?.sections[0]?.products[2]?.name).toBe('Exempelskjorta')
  })
})

describe('the markets that the catalogue may read', () => {
  beforeEach(() => {
    serve(answerCheckout)
  })

  test.each([[[2]], [[2, 3]]])(
    'also limit brands and collections, which Centra gives without markets: %o',
    async (markets) => {
      const catalogue = createCatalogue({ markets })

      // Only 102 can be read, of brand 6 and without a collection.
      expect((await catalogue.brands()).items.map(({ id }) => id)).toEqual([6])
      expect((await catalogue.collections()).items).toEqual([])
      expect((await catalogue.collectionsById([7])).missing).toEqual([7])
    },
  )

  test('give a category of several of them once', async () => {
    serve(async () =>
      Response.json({ categories: [{ category: '3', name: ['Shirts'] }] }),
    )

    expect(
      (await createCatalogue({ markets: [1, 2] }).categories()).total,
    ).toBe(1)
  })

  test('never have a bundle of another one', async () => {
    expect(await createCatalogue({ markets: [3] }).bundle(501)).toBeNull()
  })

  test.each([
    ['list', (catalogue: Catalogue) => catalogue.products({ search: 'shirt' })],
    ['list of IDs', (catalogue: Catalogue) => catalogue.productsById([101])],
  ])(
    'do not have a product whose markets are missing in a %s',
    async (_, read) => {
      serveChanged('/products', (answer) => {
        for (const product of answer.products) delete product.markets
        return answer
      })

      expect(await read(createCatalogue({ markets: [1, 2] }))).toMatchObject({
        items: [],
      })
      // Without a limit it is there, and nobody says where it is hidden.
      const { items } = await createCatalogue().productsById([101])
      expect(items).toHaveLength(1)
      expect(items[0]).not.toHaveProperty('hiddenInMarkets')
    },
  )
})

describe('a filter', () => {
  const query = { categories: [3], brands: [5], collections: [7] }

  /** Answers a request for products with these errors, and the rest as usual. */
  const refuseProducts = (status: number, errors: Record<string, unknown>) =>
    serve(async (request) =>
      pathOf(request) === '/products'
        ? Response.json({ errors }, { status })
        : answerCheckout(request),
    )

  test.each([
    ['does not list it', []],
    ['lists only custom attributes', [{ field: 'care', values: [] }]],
    ['says nothing of filters', undefined],
    ['has something else in its list', 'none'],
  ])('is applied when Centra takes it and %s', async (_, filter) => {
    serveChanged('/products', (answer) => ({ ...answer, filter }))

    const { items } = await createCatalogue().products(query)

    expect(items.map(({ id }) => id)).toEqual([101])
  })

  test('that Centra does not know is "unsupported", with what finds the request', async () => {
    const requests = refuseProducts(400, { brands: 'unknown' })

    const { traceId, ...error } = await failureOf(
      createCatalogue().products(query),
    )

    expect(error).toMatchObject({
      code: 'unsupported',
      status: 400,
      filters: ['brands'],
    })
    const [sent] = requests.filter((request) => pathOf(request) === '/products')
    expect(traceId).toBe(sent?.headers.get('X-Correlation-ID'))
  })

  test('that Centra does not know is "unsupported" whatever else the store does not have', async () => {
    serve((request) => answerCheckout(request, { filters: ['categories'] }))

    expect(
      await failureOf(
        createCatalogue({ language: 'zz' }).products({
          categories: [999],
          brands: [5],
        }),
      ),
    ).toMatchObject({ code: 'unsupported', filters: ['brands'] })
  })

  test.each<[string, number, Record<string, unknown>]>([
    ['a field that is not a filter', 400, { sortOrder: 'unknown' }],
    ['another field too', 400, { brands: 'unknown', sortOrder: 'unknown' }],
    ['a filter for another reason', 400, { brands: 'invalid' }],
    ['a filter without a text', 400, { brands: null }],
    ['a filter with an object', 400, { brands: { toString: '5' } }],
    ['an ID for another reason', 400, { brands: 'invalid: 5' }],
    ['a filter without saying which ID', 404, { brands: 'not found' }],
    ['an ID that was not sent', 404, { brands: 'not found: 51' }],
    [
      'another field besides an ID',
      404,
      { brands: 'not found: 5', market: 'not found' },
    ],
  ])('is "refused" when Centra refuses %s', async (_, status, errors) => {
    const requests = refuseProducts(status, errors)

    expect(await failureOf(createCatalogue().products(query))).toMatchObject({
      code: 'refused',
      status,
      filters: undefined,
    })
    expect(await sentTo(requests, '/products')).toHaveLength(1)
  })

  test('that was not sent is "refused" when Centra does not know it', async () => {
    refuseProducts(400, { brands: 'unknown' })

    expect(
      await failureOf(createCatalogue().products({ categories: [3] })),
    ).toMatchObject({ code: 'refused' })
  })

  test('is sent again without the IDs that the store does not have, and not at all without any other', async () => {
    const requests = serve(answerCheckout)
    const catalogue = createCatalogue()

    await catalogue.products({ categories: [999, 3, 998], brands: [5] })
    expect(await sentTo(requests, '/products')).toMatchObject([
      { categories: [999, 3, 998], brands: [5] },
      { categories: [3], brands: [5] },
    ])

    requests.length = 0
    await catalogue.products({ categories: [3], brands: [999] })
    expect(await sentTo(requests, '/products')).toHaveLength(1)
  })
})

describe('a language that the store does not have', () => {
  test('is left out, and never makes a bundle seem missing', async () => {
    const requests = serve(answerCheckout)

    const bundle = await createCatalogue({ language: 'zz' }).bundle(501)

    expect(bundle?.name).toBe('Example outfit')
    const sent = await sentTo(requests, '/bundles/501')
    expect(sent.map(({ language }) => language)).toEqual(['zz', undefined])
  })

  test('is not sent again when an ID is left out too', async () => {
    const requests = serve(answerCheckout)

    await createCatalogue({ language: 'zz' }).products({
      categories: [3, 999],
      search: 'shirt',
    })

    const sent = await sentTo(requests, '/products')
    expect(sent).toMatchObject([
      { language: 'zz', categories: [3, 999], search: 'shirt' },
      { categories: [3, 999], search: 'shirt' },
      { categories: [3], search: 'shirt' },
    ])
    expect(sent.map(({ language }) => language)).toEqual([
      'zz',
      undefined,
      undefined,
    ])
  })

  test.each([
    ['refuses it for another reason', 'zz', 'invalid'],
    ['refuses one that was not sent', undefined, 'not found'],
  ])('is an error when Centra %s', async (_, language, reason) => {
    const requests = serve(async () =>
      Response.json({ errors: { language: reason } }, { status: 400 }),
    )

    expect(
      await failureOf(createCatalogue({ language }).categories()),
    ).toMatchObject({ code: 'refused' })
    expect(requests).toHaveLength(1)
  })
})

describe('a product', () => {
  const readChanged = async (changes: object, details = {}) => {
    serveChanged('/products', (answer) => ({
      ...answer,
      products: answer.products.map((product) => ({
        ...product,
        ...changes,
      })),
    }))
    return (await createCatalogue().productsById([101], details)).items[0]
  }

  test('has no alternative text when Centra does not give it', async () => {
    expect((await readChanged({ mediaObjects: undefined }))?.picture).toEqual({
      url: 'https://example.com/shirt.jpg',
      alt: null,
    })
  })

  test.each<[unknown, string | null]>([
    [{ altText: 'A blue shirt' }, 'A blue shirt'],
    [[null], null],
    ['shirt', null],
    [[{ altText: { en: 'A blue shirt' } }], null],
    [[{ altText: '' }], null],
  ])(
    'is right with its picture when mediaObjects is %o',
    async (mediaObjects, alt) => {
      expect((await readChanged({ mediaObjects }))?.picture).toEqual({
        url: 'https://example.com/shirt.jpg',
        alt,
      })
    },
  )

  test('can have its markets as an object', async () => {
    serveChanged('/products', (answer) => ({
      ...answer,
      products: answer.products.map((product) => ({
        ...product,
        markets: { 0: 1, 2: '3' },
      })),
    }))

    const { items } = await createCatalogue({ markets: [1, 2] }).productsById([
      101,
    ])

    expect(items[0]?.hiddenInMarkets).toEqual([{ id: 2, name: 'South' }])
  })

  test('has a picture of another size when the store has no standard one', async () => {
    const media = { big: ['https://example.com/big.jpg'] }

    expect((await readChanged({ media }))?.picture?.url).toBe(media.big[0])
  })

  test.each([[{}], [[]], [undefined], [{ standard: [] }]])(
    'has no picture when its media are %o',
    async (media) => {
      expect((await readChanged({ media, mediaObjects: [] }))?.picture).toBe(
        null,
      )
    },
  )

  test.each(['', '0', '-1', '1.5', null, undefined])(
    'has no brand, collection or category when their ID is %o',
    async (id) => {
      const changes = { brand: id, collection: id, category: id }

      expect(
        await readChanged(changes, {
          brand: true,
          collection: true,
          category: true,
        }),
      ).toMatchObject({ brand: null, collection: null, category: null })
    },
  )

  test('can have an empty URI', async () => {
    expect((await readChanged({ uri: '' }))?.uri).toBe('')
  })

  test('has the price without a discount when Centra gives no other', async () => {
    const prices = { 9: { price: '10.00 EUR', priceAsNumber: 10 } }

    expect((await readChanged({ prices }, { priceList: 9 }))?.price).toEqual({
      value: 10,
      currency: 'EUR',
      formatted: '10.00 EUR',
    })
  })

  test.each<[string, object, number]>([
    ['is empty', { prices: { 9: { price: null, priceAsNumber: null } } }, 9],
    ['is not there', { prices: [] }, 9],
    ['has no number', { prices: { 9: { price: '10.00 EUR' } } }, 9],
    ['has no text', { prices: { 9: { priceAsNumber: 10 } } }, 9],
    [
      'is of a price list that the store does not have',
      { prices: { 7: { price: '10.00 EUR', priceAsNumber: 10 } } },
      7,
    ],
    [
      'depends on what is chosen in a bundle',
      { bundleInfo: { type: 'flexible', priceType: 'dynamic' } },
      9,
    ],
  ])('has no price when it %s', async (_, changes, priceList) => {
    expect((await readChanged(changes, { priceList }))?.price).toBeNull()
  })

  test('has a price when it is a bundle whose price does not depend on what is chosen', async () => {
    const bundleInfo = { type: 'flexible', priceType: 'static' }

    expect(
      (await readChanged({ bundleInfo }, { priceList: 9 }))?.price,
    ).toMatchObject({ value: 10 })
  })

  test('without an ID is an error', async () => {
    serveChanged('/products', (answer) => ({
      ...answer,
      products: [{ name: 'Example' }],
    }))

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'unexpected',
    })
  })
})

describe('a bundle', () => {
  test('keeps a product that Centra does not describe, with only its ID', async () => {
    serveChanged('/bundles/501', (answer) => ({
      ...answer,
      sectionProducts: answer.sectionProducts.filter(
        ({ product }) => product !== '103',
      ),
    }))

    const inside = async (options = {}) =>
      (await createCatalogue(options).bundle(501, { category: true }))
        ?.sections[0]?.products

    expect((await inside())?.map(({ id }) => id)).toEqual([103, 102, 101])
    expect((await inside())?.[0]).toEqual({
      id: 103,
      name: '',
      variant: null,
      productNumber: '',
      uri: '',
      picture: null,
      bundleType: null,
      category: null,
    })
    // Nobody can tell whether it is in the markets that can be read.
    expect((await inside({ markets: [1] }))?.map(({ id }) => id)).toEqual([101])
  })

  test('has numbers for IDs when Centra gives them as text', async () => {
    serveChanged('/bundles/501', (answer) => {
      for (const section of answer.bundle.bundleInfo.sections) {
        section.section = String(section.section)
        section.products = section.products.map(String)
      }
      return answer
    })

    const bundle = await createCatalogue().bundle(501)

    expect(bundle?.sections.map(({ id }) => id)).toEqual([12, 11])
    expect(bundle?.sections[0]?.products.map(({ id }) => id)).toEqual([
      103, 102, 101,
    ])
  })

  test.each([
    ['is not from Centra', () => new Response('<html>', { status: 404 })],
    [
      'is not about the bundle',
      () => Response.json({ errors: { route: 'not found' } }, { status: 404 }),
    ],
  ])('is an error when a 404 %s', async (_, refuse) => {
    serve(async (request) =>
      request.method === 'GET' ? answerCheckout(request) : refuse(),
    )

    expect(await failureOf(createCatalogue().bundle(501))).toMatchObject({
      code: 'unexpected',
      status: 404,
    })
  })

  test.each([[undefined], [null], [false], [[]]])(
    'is an error, and not missing, when the answer has %o in its place',
    async (bundle) => {
      serveChanged('/bundles/501', () => ({ bundle, sectionProducts: [] }))

      expect(await failureOf(createCatalogue().bundle(501))).toMatchObject({
        code: 'unexpected',
      })
    },
  )

  test('can have a section without products', async () => {
    serveChanged('/bundles/501', (answer) => {
      Object.assign(answer.bundle.bundleInfo, {
        sections: [{ section: 12, quantity: 1 }],
      })
      return answer
    })

    expect((await createCatalogue().bundle(501))?.sections).toEqual([
      { id: 12, quantity: 1, products: [] },
    ])
  })

  test.each<[string, number, Record<string, string>, string]>([
    ['the request', 406, { market: 'invalid' }, 'refused'],
    ['its ID for another reason', 404, { bundle: 'invalid' }, 'unexpected'],
    ['its ID with another status', 400, { bundle: 'not found' }, 'refused'],
    [
      'the market too',
      404,
      { bundle: 'not found', market: 'not found' },
      'refused',
    ],
  ])(
    'is an error, and not missing, when Centra refuses %s',
    async (_, status, errors, code) => {
      serve(async (request) =>
        request.method === 'GET'
          ? answerCheckout(request)
          : Response.json({ errors }, { status }),
      )

      expect(await failureOf(createCatalogue().bundle(501))).toMatchObject({
        code,
        status,
      })
    },
  )

  test('is null when Centra describes a product that is not one', async () => {
    serveChanged('/bundles/501', () => ({
      bundle: { product: '501', name: 'Example shirt' },
    }))

    expect(await createCatalogue().bundle(501)).toBeNull()
  })

  test.each<[string, (bundleInfo: Record<string, unknown>) => unknown]>([
    ['sections', ({ sections }) => ({ sections: { ...(sections as object) } })],
    [
      'products of a section',
      () => ({
        sections: [{ section: 12, quantity: 1, products: { 0: 101 } }],
      }),
    ],
    [
      'product of a section',
      () => ({ sections: [{ section: 12, quantity: 1, products: [null] }] }),
    ],
  ])('is an error when the %s cannot be read in order', async (_, change) => {
    serveChanged('/bundles/501', (answer) => {
      Object.assign(answer.bundle.bundleInfo, change(answer.bundle.bundleInfo))
      return answer
    })

    expect(await failureOf(createCatalogue().bundle(501))).toMatchObject({
      code: 'unexpected',
    })
  })

  test('is "refused" when the store has bundles off, and the secret is right', async () => {
    serve(async (request) =>
      request.method === 'GET'
        ? answerCheckout(request)
        : Response.json(
            { errors: { feature: 'not enabled' } },
            { status: 403 },
          ),
    )

    expect(await failureOf(createCatalogue().bundle(501))).toMatchObject({
      code: 'refused',
      status: 403,
      message: expect.stringContaining('feature'),
    })
  })
})

describe('a list', () => {
  const brand = { brand: '5', name: 'Example brand', uri: 'example-brand' }

  test.each([
    ['a list', [brand]],
    ['a list inside another', [[brand]]],
    ['an object by ID', { 5: brand }],
    ['a list inside an object', { object: [brand] }],
  ])('can come as %s', async (_, brands) => {
    serve(async () => Response.json({ brands }))

    expect((await createCatalogue().brands()).items).toEqual([
      { id: 5, name: 'Example brand', uri: 'example-brand' },
    ])
  })

  test.each([
    ['is not there', {}],
    ['is null', { brands: null }],
    ['is a text', { brands: 'none' }],
    ['has something else inside', { brands: ['5'] }],
    ['has nothing inside', { brands: [null] }],
  ])('is never read as an empty one when it %s', async (_, answer) => {
    serve(async () => Response.json(answer))

    expect(await failureOf(createCatalogue().brandsById([5]))).toMatchObject({
      code: 'unexpected',
    })
  })

  test.each([
    ['is empty and should have items', { products: [], productCount: 50 }],
    ['has no total', { products: [] }],
  ])('of products is "unexpected" when it %s', async (_, changes) => {
    serveChanged('/products', () => changes)

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'unexpected',
    })
  })

  test('of products is "unexpected" as an object, which loses the order', async () => {
    serveChanged('/products', (answer) => ({
      ...answer,
      products: { ...answer.products },
    }))

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'unexpected',
    })
  })

  test('of languages can have one without a code', async () => {
    serve(async () => Response.json({ languages: [{}, { language: 'SV' }] }))

    expect(await createCatalogue({ language: 'sv' }).unknownSettings()).toEqual(
      [],
    )
    expect(await createCatalogue({ language: 'zz' }).unknownSettings()).toEqual(
      ['language'],
    )
  })

  test('of languages is an error when it has something else inside', async () => {
    serve(async () => Response.json({ languages: ['sv'] }))

    expect(
      await failureOf(createCatalogue({ language: 'sv' }).unknownSettings()),
    ).toMatchObject({ code: 'unexpected' })
  })

  test('is by name and then by ID', async () => {
    serve(async () =>
      Response.json({
        brands: [
          { brand: '1', name: 'Zebra' },
          { brand: '9', name: 'apple' },
          { brand: '4', name: 'apple' },
          { brand: '7', name: 'Äpple' },
        ],
      }),
    )

    const { items } = await createCatalogue().brands()

    expect(items.map(({ id }) => id)).toEqual([4, 9, 7, 1])
  })

  test('of categories has the ones without a name', async () => {
    serve(async () =>
      Response.json({ categories: [{ category: '1', uri: 'unnamed' }] }),
    )

    expect((await createCatalogue().categories()).items).toEqual([
      { id: 1, name: [], uri: 'unnamed' },
    ])
  })
})

describe('settings that are refused', () => {
  test.each([
    ['an endpoint that is not a URL', { endpoint: 'centra' }],
    ['an endpoint without encryption', { endpoint: 'http://example.com/api' }],
    [
      'an endpoint with a password',
      { endpoint: 'https://:secret@example.com/api' },
    ],
    [
      'an endpoint with a user name',
      { endpoint: 'https://secret@example.com/api' },
    ],
    ['the secret as the endpoint', { endpoint: TOKEN }],
    ['no secret', { token: '' }],
    ['a secret with a line break', { token: `${TOKEN}\n` }],
  ])('%s, without repeating them', (_, options) => {
    let error: unknown
    try {
      createCatalogue(options)
    } catch (thrown) {
      error = thrown
    }

    expect(error).toBeInstanceOf(TypeError)
    expect(inspect(error, { depth: null, showHidden: true })).not.toMatch(
      /invented-secret|secret@/,
    )
  })
})

describe('when Centra fails', () => {
  test.each(EVERY_READ)(
    'a wrong secret is "unauthorized" for %s',
    async (_, read) => {
      serve(async () =>
        Response.json({ errors: { accessRight: 'denied' } }, { status: 401 }),
      )

      expect(
        await failureOf(read(createCatalogue({ markets: [1] }))),
      ).toMatchObject({ code: 'unauthorized', status: 401 })
    },
  )

  test.each([
    [401, { errors: { feature: 'denied' } }, 'unauthorized'],
    [403, { errors: { accessRight: 'denied' } }, 'unauthorized'],
    [400, { errors: { limit: 'invalid' } }, 'refused'],
    [406, { errors: { market: 'invalid' } }, 'refused'],
    [200, { errors: { market: 'invalid' }, categories: [] }, 'refused'],
    [404, { errors: { route: 'not found' } }, 'unexpected'],
    [400, {}, 'unexpected'],
    [500, { errors: { server: 'failed' } }, 'unexpected'],
    [500, { categories: [] }, 'unexpected'],
    [302, {}, 'unexpected'],
  ])('a %i with %o is "%s"', async (status, body, code) => {
    serve(async () => Response.json(body, { status }))

    expect(await failureOf(createCatalogue().categories())).toMatchObject({
      code,
      status,
    })
  })

  test('an empty list of errors is not one', async () => {
    serve(async () => Response.json({ errors: [], categories: [] }))

    expect((await createCatalogue().categories()).total).toBe(0)
  })

  test.each([
    ['a page that is not JSON', '<html>Down for maintenance</html>'],
    ['nothing', ''],
    ['null', 'null'],
    ['a text', '"Hello"'],
  ])('%s is "unexpected"', async (_, body) => {
    serve(async () => new Response(body))

    expect(await failureOf(createCatalogue().categories())).toMatchObject({
      code: 'unexpected',
      status: 200,
    })
  })

  test('no answer in 10 seconds is "unreachable"', async () => {
    vi.useFakeTimers()
    serve(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        }),
    )

    const failure = failureOf(createCatalogue().categories())
    await vi.advanceTimersByTimeAsync(10_000)

    expect(await failure).toMatchObject({ code: 'unreachable' })
  })

  test('a 429 is asked again after Retry-After, and is "busy" when that is too long', async () => {
    vi.useFakeTimers()
    const waits = ['5', '60']
    const requests = serve(
      async () =>
        new Response('', {
          status: 429,
          headers: { 'Retry-After': waits.shift() ?? '' },
        }),
    )

    const failure = failureOf(createCatalogue().categories())
    await vi.advanceTimersByTimeAsync(4999)
    expect(requests).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)

    expect(await failure).toMatchObject({
      code: 'busy',
      status: 429,
      retryAfter: 60,
    })
    expect(requests).toHaveLength(2)
  })

  test('the error has the ID by which Centra finds the request', async () => {
    const requests = serve(async () => new Response('', { status: 500 }))

    const { traceId, message } = await failureOf(createCatalogue().categories())

    expect(traceId).toMatch(/^[0-9a-f]{32}$/)
    expect(message).toContain(traceId)
    expect(requests[0]?.headers.get('X-Correlation-ID')).toBe(traceId)
  })
})

describe('the shared secret', () => {
  const echo = `Bearer ${TOKEN} is not valid`

  test.each<[string, () => Response | Error]>([
    ...[200, 400, 401, 403, 404, 406, 500].map(
      (status): [string, () => Response] => [
        `the errors of a ${status}`,
        () =>
          Response.json(
            { token: TOKEN, errors: { [TOKEN]: echo } },
            { status, statusText: TOKEN },
          ),
      ],
    ),
    [
      'a list with something else inside',
      () => Response.json({ products: [TOKEN], productCount: 1 }),
    ],
    [
      'a product without an ID',
      () => Response.json({ products: [{ name: TOKEN }], productCount: 1 }),
    ],
    ['a page that is not JSON', () => new Response(echo)],
    [
      'the address of a redirection',
      () =>
        new Response('', {
          status: 302,
          headers: { Location: `https://example.com/?token=${TOKEN}` },
        }),
    ],
    [
      'a 429',
      () =>
        new Response(echo, { status: 429, headers: { 'Retry-After': '60' } }),
    ],
    [
      'an error of fetch and its cause',
      () => new TypeError(echo, { cause: new Error(TOKEN) }),
    ],
  ])('is not in the error or in a log when %s has it', async (_, answer) => {
    const logs = (['debug', 'error', 'info', 'log', 'warn'] as const).map(
      (method) => vi.spyOn(console, method),
    )
    serve(async (request) => {
      if (pathOf(request) === '/markets') return answerCheckout(request)
      const result = answer()
      if (result instanceof Error) throw result
      return result
    })

    for (const read of [
      createCatalogue().products(),
      createCatalogue().brands(),
    ]) {
      const error = await failureOf(read)
      expect(error.cause).toBeUndefined()
      for (const text of [
        String(error),
        error.stack,
        JSON.stringify(error),
        inspect(error, { depth: null, showHidden: true }),
      ]) {
        expect(text).not.toContain('invented-secret')
      }
    }
    for (const log of logs) expect(log).not.toHaveBeenCalled()
  })

  test('is not in the catalogue when it is printed or serialized', () => {
    const catalogue = createCatalogue()

    expect(inspect(catalogue, { depth: null, showHidden: true })).not.toContain(
      TOKEN,
    )
    expect(JSON.stringify(catalogue)).not.toContain(TOKEN)
  })
})
