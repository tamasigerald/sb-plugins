// What only the Storefront API has: what is sent to it, and how it fails.
import { readFileSync } from 'node:fs'
import { inspect } from 'node:util'
import { buildSchema, NoDeprecatedCustomRule, parse, validate } from 'graphql'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { serve } from '../../test/network.ts'
import { answerStorefront } from '../../test/storefront-server.ts'
import {
  type Catalogue,
  CatalogueError,
  createStorefrontCatalogue,
  type StorefrontOptions,
} from '../index.ts'
import * as queries from './queries.ts'

const TOKEN = 'invented-token-0001'
const ENDPOINT = 'https://centra.example.com/api'

const createCatalogue = (options: Partial<StorefrontOptions> = {}) =>
  createStorefrontCatalogue({ endpoint: ENDPOINT, token: TOKEN, ...options })

type Sent = {
  variables: { [name: string]: unknown; where?: { id?: number[] } }
}

const variablesOf = async (request?: Request) =>
  ((await request?.json()) as Sent | undefined)?.variables

const failureOf = async (answer: Promise<unknown>): Promise<CatalogueError> => {
  const error = await answer.then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(error).toBeInstanceOf(CatalogueError)
  return error as CatalogueError
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('what is sent', () => {
  let requests: Request[]
  beforeEach(() => {
    requests = serve(answerStorefront)
  })

  test('is a POST with the token in its header and nowhere else', async () => {
    await createCatalogue().products()

    expect(requests).toHaveLength(1)
    const [request] = requests
    expect(request?.method).toBe('POST')
    expect(request?.url).toBe(ENDPOINT)
    expect(request?.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
    expect(await request?.text()).not.toContain(TOKEN)
  })

  test('is never answered from a cache, nor sent to another address', async () => {
    await createCatalogue().products()

    expect(requests[0]?.cache).toBe('no-store')
    expect(requests[0]?.redirect).toBe('manual')
  })

  test.each([
    ['products', (catalogue: Catalogue) => catalogue.products()],
    [
      'a search',
      (catalogue: Catalogue) =>
        catalogue.products({ search: 'shirt', brands: [5] }),
    ],
    ['products by ID', (catalogue: Catalogue) => catalogue.productsById([101])],
    ['a bundle', (catalogue: Catalogue) => catalogue.bundle(501)],
  ])('for %s asks for an order and for every product', async (_, read) => {
    await read(createCatalogue())

    const variables = await variablesOf(requests[0])
    expect(variables).toMatchObject({
      sort: [
        { key: 'CREATED_AT', order: 'DESC' },
        { key: 'URI', order: 'ASC' },
      ],
      where: { onlyAvailable: false, onlyPrimaryVariant: false },
    })
    expect(variables).not.toHaveProperty('market')
    expect(variables).not.toHaveProperty('languageCode')
  })

  test('for categories, brands and collections asks for the order by name and then ID', async () => {
    const catalogue = createCatalogue()

    await catalogue.categories()
    await catalogue.brands()
    await catalogue.collections()

    const sent = await Promise.all(requests.map(variablesOf))
    expect(sent.map((variables) => variables?.sort)).toEqual(
      Array(3).fill(['name_ASC', 'id_ASC']),
    )
  })

  test('does not ask for more data of a product by default', async () => {
    const catalogue = createCatalogue()

    await catalogue.products()
    await catalogue.bundle(501)

    for (const request of requests) {
      expect(await variablesOf(request)).toMatchObject({
        withBrand: false,
        withCollection: false,
        withCategory: false,
        withAttributes: false,
        withPrice: false,
      })
    }
  })

  test('has no search and no filters when they are empty', async () => {
    await createCatalogue().products({ search: ' ', brands: [] })

    const variables = await variablesOf(requests[0])
    expect(variables?.where).not.toHaveProperty('search')
    expect(variables?.where).not.toHaveProperty('filters')
  })

  test('asks which filters were applied only when it has one', async () => {
    const catalogue = createCatalogue()

    await catalogue.products()
    await catalogue.productsById([101])
    await catalogue.products({ brands: [5] })

    const sent = await Promise.all(requests.map(variablesOf))
    expect(sent.map((variables) => variables?.withFilters)).toEqual([
      false,
      false,
      true,
    ])
  })

  test('has the markets that the catalogue was created with, in every request', async () => {
    const markets = [2]
    const catalogue = createCatalogue({ markets })
    markets.push(1)

    await catalogue.products()
    await catalogue.bundle(501)
    await catalogue.categories()
    await catalogue.brands()
    await catalogue.collections()

    const sent = await Promise.all(requests.map(variablesOf))
    expect(sent.map((variables) => variables?.market)).toEqual(
      Array(5).fill([2]),
    )
  })

  test('has at most 100 IDs in each request', async () => {
    const ids = Array.from({ length: 250 }, (_, index) => 1001 + index)

    await createCatalogue().productsById(ids)

    const sent = await Promise.all(requests.map(variablesOf))
    expect(sent.map((variables) => variables?.where?.id?.length)).toEqual([
      100, 100, 50,
    ])
  })

  test('asks for the names in the chosen language', async () => {
    const catalogue = createCatalogue({ language: 'sv' })

    const { items } = await catalogue.productsById([101])
    const bundle = await catalogue.bundle(501)
    await catalogue.categories()

    expect((await variablesOf(requests[2]))?.languageCode).toEqual(['sv'])
    expect(items[0]?.name).toBe('Exempelskjorta')
    expect(bundle?.sections[0]?.products[2]?.name).toBe('Exempelskjorta')
  })
})

test('no query reads a field that Centra is going to remove', () => {
  const schema = buildSchema(
    readFileSync(
      new URL('../../schema/storefront.graphql', import.meta.url),
      'utf8',
    ),
  )

  const deprecated = Object.values(queries).flatMap((query) =>
    validate(schema, parse(query.toString()), [NoDeprecatedCustomRule]),
  )

  expect(deprecated.map(({ message }) => message)).toEqual([])
})

describe('a list that changes while its pages are read', () => {
  /** Answers each request with the next of these lists of brands, and the last one stays. */
  const serveBrands = (...lists: number[][]) =>
    serve(async (request) => {
      const ids = (lists.length > 1 ? lists.shift() : lists[0]) ?? []
      const { page, limit } = (await variablesOf(request)) as {
        page: number
        limit: number
      }
      const lastPage = Math.ceil(ids.length / limit)
      return Response.json({
        data: {
          brands: {
            list: ids
              .slice((page - 1) * limit, page * limit)
              .map((id) => ({ id, name: `Brand ${id}`, uri: `brand-${id}` })),
            pagination: {
              currentPage: page,
              lastPage,
              hasNextPage: page < lastPage,
              total: ids.length,
            },
            userErrors: [],
          },
        },
      })
    })

  /** The brands from `first` to 230. */
  const brandsFrom = (first: number) =>
    Array.from({ length: 231 - first }, (_, index) => first + index)

  test('is read again, so a brand that moved to an earlier page is not missing', async () => {
    const requests = serveBrands(brandsFrom(1), brandsFrom(2))

    const { items, missing } = await createCatalogue().brandsById([101, 1])

    expect(items.map(({ id }) => id)).toEqual([101])
    expect(missing).toEqual([1])
    // Two pages until the change is seen, and then the three of the new list.
    expect(requests).toHaveLength(5)
  })

  test('is read again when it loses the page that is asked for', async () => {
    const requests = serveBrands(brandsFrom(1), brandsFrom(1), brandsFrom(31))

    const { items, missing } = await createCatalogue().brandsById([230, 1])

    expect(items.map(({ id }) => id)).toEqual([230])
    expect(missing).toEqual([1])
    // The third page has no items any more, and the new list has two pages.
    expect(requests).toHaveLength(5)
  })

  test('ends without an error when it loses that page in the last attempt', async () => {
    const requests = serveBrands(
      ...[1, 2, 3, 4, 5, 5].map(brandsFrom),
      brandsFrom(31),
    )

    const { items } = await createCatalogue().brandsById([31])

    expect(items.map(({ id }) => id)).toEqual([31])
    expect(requests).toHaveLength(7)
  })

  test('is read in the order of the IDs, so a brand that is renamed stays in its page', async () => {
    const requests = serveBrands(brandsFrom(1))

    await createCatalogue().brandsById([230])

    const sent = await Promise.all(requests.map(variablesOf))
    expect(sent.map((variables) => variables?.sort)).toEqual(
      Array(3).fill(['id_ASC']),
    )
  })

  test('is read three times at most', async () => {
    const requests = serveBrands(
      ...Array.from({ length: 20 }, (_, index) => brandsFrom(1 + index)),
    )

    const { items } = await createCatalogue().brandsById([230])

    expect(items.map(({ id }) => id)).toEqual([230])
    // Two pages in each of the first two attempts, and three in the last one.
    expect(requests).toHaveLength(7)
  })

  test('ends when Centra answers with another page than the one asked for', async () => {
    const pagination = {
      currentPage: 1,
      lastPage: 2,
      hasNextPage: true,
      total: 101,
    }
    const requests = serve(async () => {
      if (requests.length > 5) throw new Error('It never ends')
      return Response.json({
        data: { brands: { list: [], pagination, userErrors: [] } },
      })
    })

    expect((await createCatalogue().brandsById([5])).missing).toEqual([5])
    expect(requests).toHaveLength(2)
  })
})

test.each([
  ['only some of its values', [{ key: 'brands', selectedValues: ['5'] }]],
  ['none of its values', [{ key: 'brands', selectedValues: [] }]],
  ['only another filter', [{ key: 'categories', selectedValues: ['5', '6'] }]],
  ['no filter', []],
  ['nothing about it', null],
])(
  'a filter is "unsupported" when Centra says that it applied %s',
  async (_, filters) => {
    serve(async (request) => {
      const answer = (await (await answerStorefront(request)).json()) as {
        data: { displayItems: { filters: unknown } }
      }
      answer.data.displayItems.filters = filters
      return Response.json(answer)
    })

    expect(
      await failureOf(createCatalogue().products({ brands: [5, 6] })),
    ).toMatchObject({ code: 'unsupported', filters: ['brands'] })
  },
)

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
    ['the token as the endpoint', { endpoint: TOKEN }],
    ['no token', { token: '' }],
    ['a token with a line break', { token: `${TOKEN}\n` }],
  ])('%s, without repeating them', (_, options) => {
    let error: unknown
    try {
      createCatalogue(options)
    } catch (thrown) {
      error = thrown
    }

    expect(error).toBeInstanceOf(TypeError)
    expect(inspect(error, { depth: null, showHidden: true })).not.toMatch(
      /invented-token|secret/,
    )
  })
})

describe('when Centra fails', () => {
  test('an address that does not answer is "unreachable"', async () => {
    serve(async () => {
      throw new TypeError('fetch failed')
    })

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'unreachable',
    })
  })

  test('it is "unreachable" when 10 seconds pass without an answer', async () => {
    vi.useFakeTimers()
    serve(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        }),
    )

    const failure = failureOf(createCatalogue().products())
    await vi.advanceTimersByTimeAsync(10_000)

    expect(await failure).toMatchObject({ code: 'unreachable' })
  })

  test('it is "unreachable" when the answer stops halfway', async () => {
    vi.useFakeTimers()
    serve(
      async ({ signal }) =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('{"data":'))
              signal.addEventListener('abort', () =>
                controller.error(signal.reason),
              )
            },
          }),
        ),
    )

    const failure = failureOf(createCatalogue().products())
    await vi.advanceTimersByTimeAsync(10_000)

    expect(await failure).toMatchObject({ code: 'unreachable' })
  })

  test.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [302, 'unexpected'],
    [404, 'unexpected'],
    [500, 'unexpected'],
  ])('a %i is "%s"', async (status, code) => {
    serve(async () => new Response('{}', { status }))

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code,
      status,
    })
  })

  test('a 500 is "unexpected" even when it has data', async () => {
    serve(async (request) => {
      const answer = await answerStorefront(request)
      return new Response(answer.body, { status: 500 })
    })

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'unexpected',
      status: 500,
    })
  })

  test.each([
    ['a page that is not JSON', '<html>Down for maintenance</html>'],
    ['JSON without data', '{}'],
    ['nothing', ''],
    ['null', 'null'],
  ])('%s is "unexpected"', async (_, body) => {
    serve(async () => new Response(body))

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'unexpected',
    })
  })

  test.each<[string, (catalogue: Catalogue) => Promise<unknown>]>([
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
  ])('a token in session mode is "refused" for %s', async (_, read) => {
    serve((request) => answerStorefront(request, { mode: 'SESSION' }))

    expect(await failureOf(read(createCatalogue()))).toMatchObject({
      code: 'refused',
    })
  })

  test('an error of the query is "refused"', async () => {
    serve(async () =>
      Response.json({ errors: [{ message: 'Not in this mode' }] }),
    )

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'refused',
    })
  })

  test('an error of the query is "refused", even with part of the data', async () => {
    serve(async () =>
      Response.json({
        data: { displayItems: { list: [] }, markets: null },
        errors: [{ message: 'Not in this mode' }],
      }),
    )

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'refused',
    })
  })

  test('an error inside a list is "refused"', async () => {
    serve(async () =>
      Response.json({
        data: {
          brands: { list: [], userErrors: [{ message: 'Not possible' }] },
        },
      }),
    )

    expect(await failureOf(createCatalogue().brands())).toMatchObject({
      code: 'refused',
    })
  })

  test('a list that is not there is never read as an empty one', async () => {
    serve(async () => Response.json({ data: { brands: null } }))

    expect(await failureOf(createCatalogue().brandsById([5]))).toMatchObject({
      code: 'unexpected',
    })
  })

  test.each([
    [1, 3],
    [3, 3],
  ])(
    'a null list for page %i of %i is "unexpected", because it should have items',
    async (page, lastPage) => {
      const pagination = {
        currentPage: page,
        lastPage,
        hasNextPage: page < lastPage,
        total: 50,
      }
      serve(async () =>
        Response.json({
          data: {
            displayItems: { list: null, pagination, userErrors: [] },
            markets: [],
          },
        }),
      )

      expect(
        await failureOf(createCatalogue().products({ page })),
      ).toMatchObject({ code: 'unexpected' })
    },
  )

  test('the error has the trace ID that Centra asks for in a support ticket', async () => {
    const requests = serve(async () => new Response('', { status: 500 }))

    const { traceId, message } = await failureOf(createCatalogue().products())

    expect(traceId).toMatch(/^[0-9a-f]{32}$/)
    expect(message).toContain(traceId)
    expect(requests[0]?.headers.get('traceparent')).toMatch(
      new RegExp(`^00-${traceId}-[0-9a-f]{16}-01$`),
    )
  })
})

test('a category without a name has an empty one', async () => {
  serve(async () =>
    Response.json({
      data: {
        categories: {
          list: [{ id: 1, name: null, uri: 'unnamed' }],
          pagination: {
            currentPage: 1,
            lastPage: 1,
            hasNextPage: false,
            total: 1,
          },
          userErrors: [],
        },
      },
    }),
  )

  expect((await createCatalogue().categories()).items).toEqual([
    { id: 1, name: [], uri: 'unnamed' },
  ])
})

test('no timer is left after an answer, which would keep a process open', async () => {
  vi.useFakeTimers()
  serve(answerStorefront)

  await createCatalogue().products()

  expect(vi.getTimerCount()).toBe(0)
})

describe('when Centra is busy', () => {
  const NOW = new Date('2026-05-04T10:00:00Z')

  const busy = (retryAfter?: string) =>
    new Response('', {
      status: 429,
      headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter },
    })

  /** Answers with these first, and then as usual. */
  const serveBusy = (...answers: Response[]) =>
    serve(async (request) => answers.shift() ?? answerStorefront(request))

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
  })

  test.each([
    ['the seconds of Retry-After', '5', 5],
    ['until the date of Retry-After', 'Mon, 04 May 2026 10:00:07 GMT', 7],
    [
      'a second when Retry-After is in the past',
      'Mon, 04 May 2026 09:00:00 GMT',
      1,
    ],
    ['a second without Retry-After', undefined, 1],
    ['a second when Retry-After makes no sense', 'soon', 1],
  ])('it waits %s and asks again', async (_, retryAfter, seconds) => {
    const requests = serveBusy(busy(retryAfter))

    const answer = createCatalogue().productsById([101])
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 1)
    expect(requests).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)

    expect((await answer).items).toHaveLength(1)
    expect(requests).toHaveLength(2)
  })

  test('it gives up without waiting when Centra asks for more than 10 seconds', async () => {
    const requests = serveBusy(busy('60'))

    expect(await failureOf(createCatalogue().products())).toMatchObject({
      code: 'busy',
      status: 429,
      retryAfter: 60,
    })
    expect(requests).toHaveLength(1)
  })

  test('it gives up when all the waits add up to more than 10 seconds', async () => {
    const requests = serveBusy(busy('5'), busy('5'), busy('5'))

    const failure = failureOf(createCatalogue().products())
    await vi.advanceTimersByTimeAsync(10_000)

    expect(await failure).toMatchObject({ code: 'busy', retryAfter: 5 })
    expect(requests).toHaveLength(3)
  })
})

describe('the token', () => {
  const echo = { message: `Bearer ${TOKEN} is not valid` }

  test.each<[string, () => Response | Error]>([
    ['the error of a query', () => Response.json({ errors: [echo] })],
    [
      'the extensions of an answer',
      () => Response.json({ errors: [], extensions: { token: TOKEN } }),
    ],
    [
      'an error inside a list',
      () => Response.json({ data: { displayItems: { userErrors: [echo] } } }),
    ],
    [
      'a 401',
      () => new Response(echo.message, { status: 401, statusText: TOKEN }),
    ],
    ['a 500', () => new Response(echo.message, { status: 500 })],
    ['a page that is not JSON', () => new Response(`${TOKEN} is not valid`)],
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
        new Response(echo.message, {
          status: 429,
          headers: { 'Retry-After': '60' },
        }),
    ],
    [
      'an error of fetch and its cause',
      () => new TypeError(echo.message, { cause: new Error(TOKEN) }),
    ],
  ])('is not in the error or in a log when %s has it', async (_, answer) => {
    const logs = (['debug', 'error', 'info', 'log', 'warn'] as const).map(
      (method) => vi.spyOn(console, method),
    )
    serve(async () => {
      const result = answer()
      if (result instanceof Error) throw result
      return result
    })

    const error = await failureOf(createCatalogue().products())

    expect(error.cause).toBeUndefined()
    for (const text of [
      String(error),
      error.stack,
      JSON.stringify(error),
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      expect(text).not.toContain('invented-token')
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
