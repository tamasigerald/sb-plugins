// What every adapter must do. Each one has a server that answers from the same
// invented store, so they have to return the same.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { answerCheckout } from '../test/checkout-server.ts'
import { serve } from '../test/network.ts'
import { answerStorefront } from '../test/storefront-server.ts'
import {
  type Catalogue,
  CatalogueError,
  createCheckoutCatalogue,
  createStorefrontCatalogue,
  type PageQuery,
  type ProductQuery,
  type StorefrontOptions,
} from './index.ts'

type Options = Pick<StorefrontOptions, 'markets' | 'language' | 'onRequest'>

const adapters = [
  {
    api: 'Storefront API',
    answer: answerStorefront,
    createCatalogue: (options: Options = {}) =>
      createStorefrontCatalogue({
        endpoint: 'https://centra.example.com/api',
        token: 'invented-token-0001',
        ...options,
      }),
  },
  {
    api: 'Checkout API',
    answer: answerCheckout,
    createCatalogue: (options: Options = {}) =>
      createCheckoutCatalogue({
        endpoint: 'https://centra.example.com/api/checkout',
        token: 'invented-token-0001',
        ...options,
      }),
  },
]

describe.each(adapters)('$api', ({ answer, createCatalogue }) => {
  let requests: Request[]
  beforeEach(() => {
    requests = serve(answer)
  })
  afterEach(() => vi.unstubAllGlobals())

  describe('onRequest', () => {
    test('is called once for each request, also for one that is sent again', async () => {
      vi.useFakeTimers()
      let isBusy = true
      requests = serve(async (request) => {
        if (!isBusy) return answer(request)
        isBusy = false
        return new Response('', { status: 429 })
      })
      const onRequest = vi.fn()

      const products = createCatalogue({ onRequest }).products()
      await vi.runAllTimersAsync()
      await products
      vi.useRealTimers()

      expect(requests.length).toBeGreaterThan(1)
      expect(onRequest).toHaveBeenCalledTimes(requests.length)
    })

    test('stops the request when it throws, with its own error', async () => {
      const error = new Error('No more')
      const catalogue = createCatalogue({
        onRequest: () => {
          throw error
        },
      })

      await expect(catalogue.products()).rejects.toBe(error)
      expect(requests).toEqual([])
    })
  })

  describe('the settings that the store does not have', () => {
    test.each([
      ['none without markets or a language', {}, []],
      ['none when it has them', { markets: [1, 3], language: 'sv' }, []],
      ['none for a language in capital letters', { language: 'SV' }, []],
      [
        'none for a language whose own code has them',
        { language: 'qaa-XA' },
        [],
      ],
      ['the language', { markets: [1], language: 'zz' }, ['language']],
      ['a market', { markets: [999], language: 'sv' }, ['markets']],
      ['a market among others', { markets: [1, 999, 2] }, ['markets']],
      ['both', { markets: [999], language: 'zz' }, ['markets', 'language']],
    ])('are %s', async (_, options, expected) => {
      expect(await createCatalogue(options).unknownSettings()).toEqual(expected)
    })
  })

  test('with a market that the store does not have, nothing of it is returned, and it is not an error', async () => {
    const read = async (markets: number[]) => {
      const catalogue = createCatalogue({ markets })
      return [
        await catalogue.products({ limit: 100 }),
        await catalogue.categories(),
      ]
    }

    for (const page of await read([999])) {
      expect(page).toMatchObject({ items: [], total: 0 })
    }
    const both = await read([1, 999])
    expect(both).toEqual(await read([1]))
    for (const { items } of both) expect(items).not.toEqual([])
  })

  test('with a language that the store does not have, everything comes with the default names', async () => {
    const read = async (language?: string) => {
      const catalogue = createCatalogue({ language, markets: [1, 2] })
      return [
        await catalogue.products({ search: 'shirt', category: true }),
        await catalogue.products({ categories: [3, 999] }),
        await catalogue.productsById([101, 999]),
        await catalogue.categories(),
        await catalogue.categoriesById([3, 999]),
        await catalogue.brands(),
        await catalogue.collectionsById([7]),
        await catalogue.bundle(501),
        await catalogue.bundle(999),
      ]
    }

    const answers = await read('zz')

    expect(answers).toEqual(await read())
    expect(answers[0]).toMatchObject({ items: [{ name: 'Example shirt' }] })
    expect(answers[7]).toMatchObject({ name: 'Example outfit' })
  })

  describe('products', () => {
    test('come with their picture, name, variant, product number, URI and hidden markets', async () => {
      const { items } = await createCatalogue().products({ search: 'shirt' })

      expect(items).toEqual([
        {
          id: 101,
          name: 'Example shirt',
          variant: 'Blue',
          productNumber: 'EX-101',
          uri: 'example-shirt-blue',
          picture: {
            url: 'https://example.com/shirt.jpg',
            alt: 'A blue shirt',
          },
          hiddenInMarkets: [
            { id: 2, name: 'South' },
            { id: 3, name: 'Outlet' },
          ],
          bundleType: null,
        },
      ])
    })

    test('are read page by page, each one once and the newest first', async () => {
      const catalogue = createCatalogue()

      const pages = [
        await catalogue.products({ page: 1, limit: 100 }),
        await catalogue.products({ page: 2, limit: 100 }),
        await catalogue.products({ page: 3, limit: 100 }),
      ]

      const ids = pages.flatMap(({ items }) => items.map(({ id }) => id))
      expect(ids.slice(0, 4)).toEqual([501, 101, 102, 502])
      expect(new Set(ids).size).toBe(254)
      expect(pages.map(({ items }) => items.length)).toEqual([100, 100, 54])
      expect(pages[2]).toMatchObject({ page: 3, lastPage: 3, total: 254 })
    })

    test('come in the first page of 20 when no page is asked for', async () => {
      const { items, page, lastPage } = await createCatalogue().products()

      expect(items).toHaveLength(20)
      expect({ page, lastPage }).toEqual({ page: 1, lastPage: 13 })
    })

    test('of a page after the last one are none, and the answer says which one is the last', async () => {
      expect(await createCatalogue().products({ page: 9, limit: 100 })).toEqual(
        { items: [], page: 9, lastPage: 3, total: 254 },
      )
    })

    test('that match nothing are an empty page', async () => {
      const catalogue = createCatalogue()
      const search = 'nothing like this'

      expect(await catalogue.products({ search })).toEqual({
        items: [],
        page: 1,
        lastPage: 1,
        total: 0,
      })
      expect(await catalogue.products({ search, page: 2 })).toEqual({
        items: [],
        page: 2,
        lastPage: 1,
        total: 0,
      })
    })

    test('can be filtered by category, brand and collection', async () => {
      const catalogue = createCatalogue()
      const idsOf = async (query: ProductQuery) =>
        (await catalogue.products(query)).items.map(({ id }) => id)

      expect(await idsOf({ categories: [3] })).toEqual([501, 101, 102])
      expect(await idsOf({ brands: [5, 6] })).toEqual([101, 102])
      expect(await idsOf({ collections: [7] })).toEqual([101])
      expect(await idsOf({ categories: [3], brands: [6] })).toEqual([102])
      expect(await idsOf({ categories: [3], search: 'outfit' })).toEqual([501])
      expect(await idsOf({ search: 'nothing like this' })).toEqual([])
    })

    test.each<[string, ProductQuery, string[], string[]]>([
      ['brand', { brands: [5] }, ['categories', 'collections'], ['brands']],
      ['category', { categories: [3] }, ['brands'], ['categories']],
      ['collection', { collections: [7] }, [], ['collections']],
      [
        'brand, but by category,',
        { categories: [3], brands: [6] },
        ['categories'],
        ['brands'],
      ],
      [
        'brand or collection',
        { brands: [5], collections: [7] },
        ['categories'],
        ['brands', 'collections'],
      ],
      [
        'brand, when nothing matches,',
        { brands: [5], search: 'nothing like this' },
        ['categories'],
        ['brands'],
      ],
      [
        'brand, after the last page,',
        { brands: [5], page: 99 },
        ['categories'],
        ['brands'],
      ],
    ])(
      'of a store that cannot be filtered by %s are an error that says so',
      async (_, query, offered, filters) => {
        serve((request) => answer(request, { filters: offered }))

        const error = await createCatalogue()
          .products(query)
          .catch((error: unknown) => error)

        expect(error).toBeInstanceOf(CatalogueError)
        expect(error).toMatchObject({ code: 'unsupported', filters })
        for (const filter of filters) {
          expect((error as CatalogueError).message).toContain(filter)
        }
      },
    )

    test('can be read without a filter, or by one that the store has, when it lacks another', async () => {
      serve((request) => answer(request, { filters: ['categories'] }))
      const catalogue = createCatalogue()

      expect((await catalogue.products()).total).toBe(254)
      expect((await catalogue.products({ brands: [] })).total).toBe(254)
      expect((await catalogue.products({ categories: [3] })).total).toBe(3)
    })

    test('are none when the store has the filter and no product matches', async () => {
      const { items, total } = await createCatalogue().products({
        categories: [999],
      })

      expect({ items, total }).toEqual({ items: [], total: 0 })
    })

    test.each<[string, ProductQuery, number[]]>([
      ['is among others', { categories: [999, 3, 998] }, [501, 101, 102]],
      [
        'is among others in each filter',
        { categories: [3, 999], collections: [998, 7] },
        [101],
      ],
      [
        'is the only one of a filter',
        { categories: [3], collections: [999] },
        [],
      ],
      ['is the only one, after the last page', { brands: [999], page: 2 }, []],
    ])(
      'match the other IDs of a filter when one that the store does not have %s',
      async (_, query, expected) => {
        for (const markets of [undefined, [1], [1, 2, 3]]) {
          const { items, page, total } = await createCatalogue({
            markets,
          }).products(query)

          const ids = markets?.length === 1 ? [501, 101] : [501, 101, 102]
          expect(items.map(({ id }) => id)).toEqual(
            ids.filter((id) => expected.includes(id)),
          )
          expect(total).toBe(items.length)
          expect(page).toBe(query.page ?? 1)
        }
      },
    )

    test('are not filtered by an empty list or an empty search', async () => {
      const { total } = await createCatalogue().products({
        search: ' ',
        categories: [],
        brands: [],
        collections: [],
      })

      expect(total).toBe(254)
    })

    test('say which ones are bundles', async () => {
      const { items } = await createCatalogue().products({ limit: 4 })

      expect(items.map(({ id, bundleType }) => [id, bundleType])).toEqual([
        [501, 'flexible'],
        [101, null],
        [102, null],
        [502, 'fixed'],
      ])
    })

    test('have brand, collection, category, attributes and price only when they are asked for', async () => {
      const catalogue = createCatalogue()
      const { items } = await catalogue.products({
        search: 'shirt',
        brand: true,
        collection: true,
        category: true,
        attributes: ['swatch'],
        priceList: 9,
      })

      expect(items[0]).toMatchObject({
        brand: { id: 5, name: 'Brand 005', uri: 'brand-5' },
        collection: { id: 7, name: 'Collection 007', uri: 'collection-7' },
        category: { id: 3, name: ['Women', 'Shirts'], uri: 'women/shirts' },
        // Empty when the API can't return them.
        attributes: catalogue.supports.attributes
          ? [
              {
                name: 'swatch',
                elements: [
                  { key: 'hex', value: '#0000ff' },
                  { key: 'image', value: 'https://example.com/blue.png' },
                  { key: 'dark', value: 'Yes' },
                ],
              },
            ]
          : [],
        price: { value: 10, currency: 'EUR', formatted: '10.00 EUR' },
      })
    })

    test('without a brand, a collection, a category or a price say so', async () => {
      const { items } = await createCatalogue().products({
        search: 'gift box',
        brand: true,
        collection: true,
        category: true,
        attributes: ['swatch'],
        priceList: 9,
      })

      expect(items[0]).toMatchObject({
        picture: null,
        variant: null,
        brand: null,
        collection: null,
        category: null,
        attributes: [],
        price: null,
      })
    })

    test('have no attributes when the list of names is empty', async () => {
      const { items } = await createCatalogue().products({
        search: 'shirt',
        attributes: [],
      })

      expect(items[0]?.attributes).toEqual([])
    })

    test('are only those of the markets that the catalogue may read', async () => {
      const { items } = await createCatalogue({ markets: [2, 3] }).products({
        limit: 4,
      })

      expect(items.map(({ id, hiddenInMarkets }) => [id, hiddenInMarkets]))
        // 101 is only in market 1.
        .toEqual([
          [501, [{ id: 3, name: 'Outlet' }]],
          [102, []],
          [502, []],
          [expect.any(Number), []],
        ])
    })
  })

  describe('products by ID', () => {
    test('come in the order of the list, and the answer says which ones are missing', async () => {
      const { items, missing } = await createCatalogue().productsById([
        502, 999, 101, 501,
      ])

      expect(items.map(({ id }) => id)).toEqual([502, 101, 501])
      expect(missing).toEqual([999])
    })

    test('are missing when they are in Preview or inactive', async () => {
      expect(await createCatalogue().productsById([103, 104])).toEqual({
        items: [],
        missing: [103, 104],
      })
    })

    test('are missing outside the markets that the catalogue may read', async () => {
      const { items, missing } = await createCatalogue({
        markets: [2],
      }).productsById([101, 102])

      expect(items.map(({ id }) => id)).toEqual([102])
      expect(missing).toEqual([101])
    })

    test('come once when the list repeats them', async () => {
      const { items, missing } = await createCatalogue().productsById([
        102, 101, 102, 999, 999,
      ])

      expect(items.map(({ id }) => id)).toEqual([102, 101])
      expect(missing).toEqual([999])
    })

    test('can be more than Centra returns at once', async () => {
      const ids = Array.from({ length: 250 }, (_, index) => 1250 - index)

      const { items, missing } = await createCatalogue().productsById([
        ...ids,
        999,
      ])

      expect(items.map(({ id }) => id)).toEqual(ids)
      expect(missing).toEqual([999])
    })

    test('have what is asked for', async () => {
      const { items } = await createCatalogue().productsById([101], {
        brand: true,
        priceList: 8,
      })

      expect(items[0]).toMatchObject({
        brand: { id: 5 },
        price: { formatted: '20.00 EUR' },
      })
      expect(items[0]).not.toHaveProperty('collection')
    })
  })

  describe.each([
    {
      type: 'categories',
      count: 120,
      lastPage: 2,
      first: { id: 1, name: ['Category 001'], uri: 'category-1' },
      read: (catalogue: Catalogue, query?: PageQuery) =>
        catalogue.categories(query),
      readById: (catalogue: Catalogue, ids: number[]) =>
        catalogue.categoriesById(ids),
    },
    {
      type: 'brands',
      count: 230,
      lastPage: 3,
      first: { id: 1, name: 'Brand 001', uri: 'brand-1' },
      read: (catalogue: Catalogue, query?: PageQuery) =>
        catalogue.brands(query),
      readById: (catalogue: Catalogue, ids: number[]) =>
        catalogue.brandsById(ids),
    },
    {
      type: 'collections',
      count: 110,
      lastPage: 2,
      first: { id: 1, name: 'Collection 001', uri: 'collection-1' },
      read: (catalogue: Catalogue, query?: PageQuery) =>
        catalogue.collections(query),
      readById: (catalogue: Catalogue, ids: number[]) =>
        catalogue.collectionsById(ids),
    },
  ])('$type', ({ count, lastPage, first, read, readById }) => {
    test('are read page by page, by name', async () => {
      const catalogue = createCatalogue()

      const firstPage = await read(catalogue, { limit: 100 })
      const secondPage = await read(catalogue, { page: 2, limit: 100 })

      expect(firstPage.items[0]).toEqual(first)
      expect(firstPage).toMatchObject({ page: 1, total: count })
      expect(secondPage.page).toBe(2)
      expect(
        new Set([...firstPage.items, ...secondPage.items].map(({ id }) => id))
          .size,
      ).toBe(Math.min(count, 200))
    })

    test('of a page after the last one are none, and the answer says which one is the last', async () => {
      expect(await read(createCatalogue(), { page: 9, limit: 100 })).toEqual({
        items: [],
        page: 9,
        lastPage,
        total: count,
      })
    })

    test('by ID come in the order of the list, each one once, with the missing ones apart', async () => {
      const { items, missing } = await readById(createCatalogue(), [
        count,
        999,
        1,
        count,
        999,
      ])

      expect(items.map(({ id }) => id)).toEqual([count, 1])
      expect(missing).toEqual([999])
    })

    test('by ID can all be missing', async () => {
      expect(await readById(createCatalogue(), [998, 999])).toEqual({
        items: [],
        missing: [998, 999],
      })
    })

    test('by ID can be more than Centra returns at once', async () => {
      const ids = Array.from({ length: count }, (_, index) => count - index)

      const { items, missing } = await readById(createCatalogue(), ids)

      expect(items.map(({ id }) => id)).toEqual(ids)
      expect(missing).toEqual([])
    })
  })

  test.each([
    { markets: [1], sold: [5] },
    { markets: [2], sold: [6] },
    { markets: [1, 2, 3], sold: [5, 6] },
  ])(
    'brands of the markets $markets are only those of a product that can be read',
    async ({ markets, sold }) => {
      const catalogue = createCatalogue({ markets })
      // The only product of 8 is in Preview, the one of 9 is inactive, and 10 has none.
      const ids = [5, 6, 8, 9, 10]

      const { items } = await catalogue.brands()
      const { missing } = await catalogue.brandsById(ids)

      expect(items.map(({ id }) => id)).toEqual(sold)
      expect(missing).toEqual(ids.filter((id) => !sold.includes(id)))
    },
  )

  test('brands are all of them without markets, also those without a product that can be read', async () => {
    const { missing } = await createCatalogue().brandsById([8, 9, 10])

    expect(missing).toEqual([])
  })

  describe('a bundle', () => {
    test("comes with its sections and their products, in Centra's order", async () => {
      const bundle = await createCatalogue().bundle(501)

      expect(bundle).toMatchObject({
        id: 501,
        name: 'Example outfit',
        bundleType: 'flexible',
        hiddenInMarkets: [{ id: 3, name: 'Outlet' }],
      })
      expect(
        bundle?.sections.map(({ id, quantity, products }) => ({
          id,
          quantity,
          products: products.map((product) => product.id),
        })),
      ).toEqual([
        { id: 12, quantity: 1, products: [103, 102, 101] },
        // Its only product is inactive.
        { id: 11, quantity: 2, products: [] },
      ])
    })

    test('has products that the list of products does not have', async () => {
      const catalogue = createCatalogue()

      const bundle = await catalogue.bundle(501)

      expect(bundle?.sections[0]?.products[0]).toMatchObject({
        id: 103,
        name: 'Hidden scarf',
        productNumber: 'EX-103',
      })
      expect((await catalogue.productsById([103])).missing).toEqual([103])
    })

    test('gives its products what is asked for', async () => {
      const bundle = await createCatalogue().bundle(501, {
        category: true,
        priceList: 9,
      })

      expect(bundle?.category?.id).toBe(3)
      expect(bundle?.sections[0]?.products[2]).toMatchObject({
        id: 101,
        category: { id: 3 },
        price: { value: 10 },
      })
    })

    test('has only the products of the markets that the catalogue may read', async () => {
      const bundle = await createCatalogue({ markets: [2] }).bundle(501)

      expect(bundle?.sections[0]?.products.map(({ id }) => id)).toEqual([102])
    })

    test.each([
      ['that does not exist', 999],
      ['that is another product', 101],
    ])('%s is null', async (_, id) => {
      expect(await createCatalogue().bundle(id)).toBeNull()
    })
  })

  describe('a request that makes no sense never reaches Centra', () => {
    const IMPOSSIBLE_IDS = [0, -1, 1.5, Number.NaN, 2 ** 31]

    test.each([
      { page: 0 },
      { page: 1.5 },
      { page: 2 ** 31 },
      { limit: 0 },
      { limit: 101 },
      { limit: Number.NaN },
    ])('%o', async (query) => {
      const catalogue = createCatalogue()

      await expect(catalogue.products(query)).rejects.toThrow(RangeError)
      await expect(catalogue.categories(query)).rejects.toThrow(RangeError)
      await expect(catalogue.brands(query)).rejects.toThrow(RangeError)
      await expect(catalogue.collections(query)).rejects.toThrow(RangeError)
      expect(requests).toEqual([])
    })

    test.each(IMPOSSIBLE_IDS)('the ID %s', async (id) => {
      const catalogue = createCatalogue()

      for (const answer of [
        catalogue.productsById([101, id]),
        catalogue.categoriesById([id]),
        catalogue.brandsById([id]),
        catalogue.collectionsById([id]),
        catalogue.bundle(id),
        catalogue.products({ categories: [id] }),
        catalogue.products({ brands: [id] }),
        catalogue.products({ collections: [id] }),
        catalogue.products({ priceList: id }),
        catalogue.productsById([101], { priceList: id }),
        catalogue.bundle(501, { priceList: id }),
      ]) {
        await expect(answer).rejects.toThrow(RangeError)
      }
      expect(requests).toEqual([])
    })

    test('an empty list of IDs', async () => {
      const catalogue = createCatalogue()

      for (const answer of [
        catalogue.productsById([]),
        catalogue.categoriesById([]),
        catalogue.brandsById([]),
        catalogue.collectionsById([]),
      ]) {
        expect(await answer).toEqual({ items: [], missing: [] })
      }
      expect(requests).toEqual([])
    })

    test.each([...IMPOSSIBLE_IDS])('the market %s', (id) => {
      expect(() => createCatalogue({ markets: [1, id] })).toThrow(RangeError)
    })

    test('an empty list of markets, which could be read as all of them', () => {
      expect(() => createCatalogue({ markets: [] })).toThrow(RangeError)
    })
  })
})
