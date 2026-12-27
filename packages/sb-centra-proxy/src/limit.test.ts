import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { answerCheckout } from '../../sb-centra-client/test/checkout-server.ts'
import {
  answerCentra,
  codeOf,
  EDITOR,
  ERRORS,
  env,
  MOST_REQUESTS,
  reachLimit,
  start,
} from '../test/world.ts'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const SECOND = 1000

test('over the limit, a space has to wait until the minute ends, and Centra is not asked', async () => {
  const proxy = start()
  await reachLimit(proxy)
  vi.advanceTimersByTime(20 * SECOND)

  const response = await proxy.get('/v1/products')

  expect(response.status).toBe(429)
  expect(response.headers.get('Retry-After')).toBe('40')
  expect(await response.json()).toEqual({
    error: {
      code: 'too_many_requests',
      message: 'This space asked Centra too many times. Ask again in 40 s',
      retryAfter: 40,
    },
  })
  expect(proxy.asked.centra).toHaveLength(MOST_REQUESTS)

  vi.advanceTimersByTime(40 * SECOND - 1)
  const last = await proxy.get('/v1/products')
  expect(last.status).toBe(429)
  expect(last.headers.get('Retry-After')).toBe('1')
  vi.advanceTimersByTime(1)
  expect((await proxy.get('/v1/products')).status).toBe(200)
})

test('the limit of a space is not the one of another, or of its own QA', async () => {
  const proxy = start()
  await reachLimit(proxy)
  expect((await proxy.get('/v1/products')).status).toBe(429)

  const other = { token: 'second-preview-token' }
  expect((await proxy.get('/v1/products', other)).status).toBe(200)
  expect((await proxy.get('/qa/v1/products')).status).toBe(200)
})

test('the editors of a space share its limit, whatever their token', async () => {
  const proxy = start()
  await reachLimit(proxy)

  const response = await proxy.get('/v1/products', { token: 'sb_cpt_editor' })

  expect(response.status).toBe(429)
})

test('over the limit, a remembered answer still arrives, and fresh data does not', async () => {
  const proxy = start()
  await reachLimit(proxy)
  const latest = `/v1/categories?limit=1&page=${MOST_REQUESTS}`

  expect((await proxy.get(latest)).status).toBe(200)
  expect((await proxy.get(`${latest}&fresh=true`)).status).toBe(429)
  // Refusing the fresh one didn't forget it.
  expect((await proxy.get(latest)).status).toBe(200)
  expect(proxy.asked.centra).toHaveLength(MOST_REQUESTS)
})

test('fresh data counts each time', async () => {
  const proxy = start()

  for (let count = 0; count < MOST_REQUESTS; count++) {
    await proxy.get('/v1/categories?fresh=true')
  }

  expect((await proxy.get('/v1/products')).status).toBe(429)
  expect(proxy.asked.centra).toHaveLength(MOST_REQUESTS)
})

test('what does not reach Centra does not count', async () => {
  const proxy = start()

  await Promise.all(
    Array.from({ length: 2 }, () => proxy.get('/v1/categories?limit=1&page=1')),
  )
  await proxy.get('/v1/categories?limit=1&page=1')
  await proxy.get('/v1/products?page=0')
  await proxy.get('/v1/products', { token: 'other-preview-token' })
  // Its first page is the one that was already read, so all of them have room.
  await reachLimit(proxy)

  expect((await proxy.get('/v1/products')).status).toBe(429)
  expect(proxy.asked.centra).toHaveLength(MOST_REQUESTS)
})

test('what Centra does not answer counts too', async () => {
  let isDown = true
  const proxy = start({
    centra: async (request) =>
      isDown ? new Response('', { status: 500 }) : answerCentra(request),
  })
  for (let count = 0; count < MOST_REQUESTS; count++) {
    await proxy.get('/v1/products')
  }
  isDown = false

  expect(await codeOf(await proxy.get('/v1/products'))).toBe(
    'too_many_requests',
  )
})

describe('with the Checkout API, whose reads send several requests', () => {
  const env = {
    CENTRA_API: 'checkout',
    CENTRA_ENDPOINT: 'https://centra.example.com/api/checkout',
    CENTRA_MARKETS: '1,2',
  }
  const MOST = 4000

  /**
   * After `change(true)`, the store has so many products that reading them never
   * ends. Centra answers about them once `held` does.
   */
  const startEndless = (held?: Promise<void>) => {
    let isEndless = false
    const proxy = start({
      env,
      centra: async (request) => {
        if (!isEndless || !request.url.endsWith('/products')) {
          return answerCheckout(request)
        }
        await held
        const body = { ...((await request.json()) as object), skipFirst: 0 }
        const first = await answerCheckout(
          new Request(request.url, {
            method: 'POST',
            body: JSON.stringify(body),
          }),
        )
        const answer = (await first.json()) as object
        return Response.json({ ...answer, productCount: 10_000_000 })
      },
    })
    const change = (value: boolean) => {
      isEndless = value
    }
    return { ...proxy, change }
  }

  test('each request counts, and one read stops halfway at the limit', async () => {
    const proxy = startEndless()
    // One for each market.
    await proxy.get('/v1/categories')
    expect(proxy.asked.centra).toHaveLength(2)
    expect((await proxy.get('/v1/products')).status).toBe(200)
    proxy.change(true)

    const response = await proxy.get('/v1/products?fresh=true')

    expect(await codeOf(response)).toBe('too_many_requests')
    expect(proxy.asked.centra).toHaveLength(MOST)
    // What was remembered before it still arrives.
    expect((await proxy.get('/v1/products')).status).toBe(200)
    expect(await codeOf(await proxy.get('/v1/brands'))).toBe(
      'too_many_requests',
    )
    expect(proxy.asked.centra).toHaveLength(MOST)
  })

  test('a read that stops halfway fails only for who started it', async () => {
    let answer = () => {}
    const proxy = startEndless(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const search = '/v1/products?search=shirt'
    const other = { token: 'second-preview-token' }
    await proxy.get('/v1/products')
    await proxy.get('/v1/categories', other)
    const before = proxy.asked.centra.length
    proxy.change(true)

    const stopped = [proxy.get('/v1/products?fresh=true'), proxy.get(search)]
    // The markets and the first products of each one.
    await vi.waitFor(() => expect(proxy.asked.centra).toHaveLength(before + 4))
    const waiting = [proxy.get('/v1/products'), proxy.get(search, other)]
    await vi.advanceTimersByTimeAsync(1)
    // They share the two reads, and ask nothing.
    expect(proxy.asked.centra).toHaveLength(before + 4)
    answer()

    for (const response of await Promise.all(stopped)) {
      expect(await codeOf(response)).toBe('too_many_requests')
    }
    proxy.change(false)
    for (const response of await Promise.all(waiting)) {
      expect(response.status).toBe(200)
    }
  })
})

test('the health still answers over the limit', async () => {
  const proxy = start()
  await reachLimit(proxy)

  expect((await proxy.get('/v1/health', { token: null })).status).toBe(200)
})

test('the error has no token and no space', async () => {
  const response = await ERRORS.too_many_requests()
  const answer = JSON.stringify([...response.headers]) + (await response.text())

  for (const secret of [EDITOR, ...env.STORYBLOK_SPACE_IDS.split(',')]) {
    expect(answer).not.toContain(secret)
  }
})
