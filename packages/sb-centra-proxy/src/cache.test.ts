import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { answerCentra, codeOf, ERRORS, start } from '../test/world.ts'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const SECOND = 1000

describe('an answer is remembered', () => {
  test.each([
    ['/v1/products', 60],
    ['/v1/products?ids=101', 60],
    ['/v1/bundles/501', 60],
    ['/v1/categories', 300],
    ['/v1/categories?ids=3', 300],
    ['/v1/brands', 300],
    ['/v1/collections', 300],
  ])('%s for %i seconds', async (path, seconds) => {
    const { get, asked } = start()

    const first = await (await get(path)).text()
    vi.advanceTimersByTime(seconds * SECOND - 1)
    expect(await (await get(path)).text()).toBe(first)
    expect(asked.centra).toHaveLength(1)

    vi.advanceTimersByTime(1)
    await get(path)
    expect(asked.centra).toHaveLength(2)
  })

  test('whatever the order of the parameters', async () => {
    const { get, asked } = start()

    await get('/v1/products?search=shirt&limit=5')
    await get('/v1/products?limit=5&search=%20shirt')

    expect(asked.centra).toHaveLength(1)
  })

  test('once for requests that arrive together', async () => {
    const { get, asked } = start()

    await Promise.all([get('/v1/products'), get('/v1/products')])

    expect(asked.centra).toHaveLength(1)
  })

  test('also when a bundle does not exist', async () => {
    const { get, asked } = start()

    expect((await get('/v1/bundles/999')).status).toBe(404)
    expect((await get('/v1/bundles/999')).status).toBe(404)
    expect(asked.centra).toHaveLength(1)
  })
})

test.each([
  ['/v1/products', '/v1/products?page=2'],
  ['/v1/products', '/v1/products?priceList=9'],
  ['/v1/products?ids=5', '/v1/products?brands=5'],
  ['/v1/brands?ids=5', '/v1/collections?ids=5'],
  ['/v1/bundles/501', '/v1/bundles/502'],
  ['/v1/bundles/501', '/v1/bundles/501?include=brand'],
])('%s and %s have different answers', async (one, other) => {
  const { get } = start()

  const answer = await (await get(one)).text()

  expect(await (await get(other)).text()).not.toBe(answer)
})

test.each(['/products?ids=101', '/bundles/501'])(
  'QA and production are never mixed in %s',
  async (path) => {
    const { get, asked } = start()
    const nameIn = async (prefix: string) => {
      const answer = await (await get(`${prefix}/v1${path}`)).text()
      return answer.includes('QA example') ? 'QA' : 'production'
    }

    expect(await nameIn('')).toBe('production')
    expect(await nameIn('/qa')).toBe('QA')
    expect(await nameIn('')).toBe('production')
    expect(await nameIn('/qa')).toBe('QA')
    expect(asked.centra).toHaveLength(2)
  },
)

test('fresh data comes from Centra, and is what the next request gets', async () => {
  let version = 1
  const { get, asked } = start({
    centra: async (request) => {
      const answer = await (await answerCentra(request)).text()
      return new Response(answer.replaceAll('Example', `Version ${version}`))
    },
  })
  const nameOf = async (path: string) =>
    ((await (await get(path)).json()) as { items: { name: string }[] }).items[0]
      ?.name

  expect(await nameOf('/v1/products?ids=101')).toBe('Version 1 shirt')
  version = 2
  expect(await nameOf('/v1/products?ids=101')).toBe('Version 1 shirt')
  expect(await nameOf('/v1/products?ids=101&fresh=true')).toBe(
    'Version 2 shirt',
  )
  expect(await nameOf('/v1/products?ids=101')).toBe('Version 2 shirt')
  expect(asked.centra).toHaveLength(2)
})

test('when fresh data fails, the next request asks Centra again', async () => {
  let isDown = false
  const { get, asked } = start({
    centra: async (request) =>
      isDown ? new Response('', { status: 500 }) : answerCentra(request),
  })

  await get('/v1/products')
  isDown = true
  expect((await get('/v1/products?fresh=true')).status).toBe(502)
  isDown = false
  expect((await get('/v1/products')).status).toBe(200)
  expect(asked.centra).toHaveLength(3)
})

test('a failure is not remembered', async () => {
  let isDown = true
  const { get } = start({
    centra: async (request) =>
      isDown ? new Response('', { status: 500 }) : answerCentra(request),
  })

  expect((await get('/v1/products')).status).toBe(502)
  isDown = false
  expect((await get('/v1/products')).status).toBe(200)
})

test('an old request that fails does not take away a newer answer', async () => {
  let fail = () => {}
  const { get, asked } = start({
    centra: (request) =>
      asked.centra.length === 1
        ? new Promise((_, reject) => {
            fail = () => reject(new TypeError('fetch failed'))
          })
        : answerCentra(request),
  })

  const old = get('/v1/products')
  await vi.waitFor(() => expect(asked.centra).toHaveLength(1))
  await get('/v1/products?fresh=true')
  fail()

  expect((await old).status).toBe(502)
  expect((await get('/v1/products')).status).toBe(200)
  expect(asked.centra).toHaveLength(2)
})

test('when 500 answers are remembered, a new one takes the place of the oldest', async () => {
  const { get, asked } = start()
  const search = (number: number) => get(`/v1/categories?page=${number}`)

  for (let number = 1; number <= 500; number++) await search(number)
  expect(asked.centra).toHaveLength(500)
  await search(1)
  expect(asked.centra).toHaveLength(500)

  await search(501)
  expect(asked.centra).toHaveLength(501)
  await search(2)
  await search(500)
  expect(asked.centra).toHaveLength(501)
  await search(1)
  expect(asked.centra).toHaveLength(502)
})

test('an answer that comes from Centra again is no longer the oldest', async () => {
  const { get, asked } = start()
  const search = (number: number) => get(`/v1/categories?page=${number}`)

  for (let number = 1; number <= 500; number++) await search(number)
  await get('/v1/categories?page=1&fresh=true')
  await search(501)
  expect(asked.centra).toHaveLength(502)

  await search(1)
  expect(asked.centra).toHaveLength(502)
  await search(2)
  expect(asked.centra).toHaveLength(503)
})

test('an old request that ends later does not replace a newer answer', async () => {
  let end = () => {}
  const { get, asked } = start({
    centra: async (request) => {
      if (asked.centra.length > 1) return answerCentra(request)
      await new Promise<void>((resolve) => {
        end = resolve
      })
      const answer = await (await answerCentra(request)).text()
      return new Response(answer.replaceAll('Example', 'Old'))
    },
  })
  const path = '/v1/products?ids=101'

  const old = get(path)
  await vi.waitFor(() => expect(asked.centra).toHaveLength(1))
  await get(`${path}&fresh=true`)
  end()

  expect(await (await old).text()).toContain('Old shirt')
  expect(await (await get(path)).text()).toContain('Example shirt')
  expect(asked.centra).toHaveLength(2)
})

test('an old request that ends first does not stop a newer answer', async () => {
  const ends: (() => void)[] = []
  const { get, asked } = start({
    centra: async (request) => {
      const name = asked.centra.length === 1 ? 'Old' : 'New'
      await new Promise<void>((resolve) => ends.push(resolve))
      const answer = await (await answerCentra(request)).text()
      return new Response(answer.replaceAll('Example', name))
    },
  })
  const path = '/v1/products?ids=101'

  const old = get(path)
  await vi.waitFor(() => expect(ends).toHaveLength(1))
  const fresh = get(`${path}&fresh=true`)
  await vi.waitFor(() => expect(ends).toHaveLength(2))
  // Of the two that are under way, it shares the newer one.
  const waiting = get(path)
  await vi.advanceTimersByTimeAsync(1)
  ends[0]?.()
  expect(await (await old).text()).toContain('Old shirt')
  ends[1]?.()

  for (const answer of [fresh, waiting, get(path)]) {
    expect(await (await answer).text()).toContain('New shirt')
  }
  expect(await (await get(path)).text()).toContain('New shirt')
  expect(asked.centra).toHaveLength(2)
})

test('invented tokens never push out the check of an editor', async () => {
  const { get, asked } = start()
  await get('/v1/products')

  await Promise.all(
    Array.from({ length: 1000 }, (_, index) =>
      get('/v1/products', { token: `invented-${index}` }),
    ),
  )
  expect(asked.storyblok).toHaveLength(1001)

  await get('/v1/products')
  expect(asked.storyblok).toHaveLength(1001)
})

describe('a remembered answer is not given', () => {
  test.each([
    ['without a token', null, 401],
    ['with an empty one', '', 401],
    ['with the public one', 'public-token', 401],
    ['with one of another space', 'other-preview-token', 401],
  ])('%s', async (_, token, status) => {
    const { get } = start()
    await get('/v1/products?ids=101')

    const response = await get('/v1/products?ids=101', { token })

    expect(response.status).toBe(status)
    expect(await response.text()).not.toContain('shirt')
  })
})

describe('nothing outside the proxy may store', () => {
  test.each([
    ['products', '/v1/products', undefined, undefined],
    ['a bundle', '/qa/v1/bundles/501', undefined, undefined],
    ['the health', '/v1/health', null, undefined],
    ['an answer to OPTIONS', '/v1/products', null, 'OPTIONS'],
  ])('%s', async (_, path, token, method) => {
    const { headers } = await start().get(path, { token, method })

    expect(headers.get('Cache-Control')).toBe('private, no-store')
    expect(headers.get('CDN-Cache-Control')).toBe('no-store')
  })

  test.each(Object.entries(ERRORS))('the error %s', async (code, fail) => {
    const response = await fail()

    expect(await codeOf(response.clone())).toBe(code)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('CDN-Cache-Control')).toBe('no-store')
  })
})
