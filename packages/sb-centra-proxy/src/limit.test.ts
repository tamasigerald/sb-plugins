import { afterEach, beforeEach, expect, test, vi } from 'vitest'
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
