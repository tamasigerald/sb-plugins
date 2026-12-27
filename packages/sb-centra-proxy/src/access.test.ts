import { afterEach, describe, expect, test, vi } from 'vitest'
import { answerStoryblok, codeOf, start } from '../test/world.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('who may ask', () => {
  test.each([
    ['the preview token, which an admin has', 'preview-token'],
    ['the signed token of another editor', 'sb_cpt_editor'],
    ['the token of the second space of the list', 'second-preview-token'],
  ])('%s is accepted', async (_, token) => {
    const { get } = start()

    expect((await get('/v1/products', { token })).status).toBe(200)
  })

  test.each([
    ['the token of another space', 'other-preview-token'],
    ["the space's public token, which stores show", 'public-token'],
    ['an expired or invented token', 'sb_cpt_expired'],
    [
      'a public token that tries to change the question',
      'public-token&version=published',
    ],
    ['a token with a space in it', 'preview token'],
    ['the text of a token that is null', 'null'],
  ])('%s is refused, without a word about the settings', async (_, token) => {
    const { get, asked } = start()

    const response = await get('/v1/products', { token })

    expect(response.status).toBe(401)
    expect(response.headers.get('WWW-Authenticate')).toBe('Bearer')
    expect(await response.json()).toEqual({
      error: {
        code: 'access_denied',
        message: "The token isn't one of an editor of this store",
      },
    })
    expect(asked.centra).toEqual([])
  })

  test.each([
    ['an empty token', ''],
    ['no token', null],
  ])('%s is refused with an error of its own', async (_, token) => {
    const { get, asked } = start()

    const response = await get('/v1/products', { token })

    expect(response.status).toBe(401)
    expect(await codeOf(response)).toBe('no_token')
    expect(asked).toEqual({ storyblok: [], centra: [] })
  })

  test('a token in the URL is refused', async () => {
    const { get, asked } = start()

    const response = await get('/v1/products?token=preview-token', {
      token: null,
    })

    expect(await codeOf(response)).toBe('no_token')
    expect(asked.storyblok).toEqual([])
  })

  test('another kind of authorization is refused', async () => {
    const { proxy } = start()

    const response = await proxy(
      new Request('https://proxy.example.com/v1/products', {
        headers: { Authorization: 'Basic preview-token' },
      }),
    )

    expect(await codeOf(response)).toBe('no_token')
  })

  test('the check asks Storyblok for the draft, which a public token cannot read', async () => {
    const { get, asked } = start()

    await get('/v1/products')

    expect(asked.storyblok.map(({ url }) => url)).toEqual([
      'https://api.storyblok.com/v2/cdn/spaces/me?version=draft&token=preview-token',
    ])
    expect(asked.storyblok[0]?.cache).toBe('no-store')
  })

  test('the check asks the region of each space', async () => {
    const { get, asked } = start({
      env: { STORYBLOK_SPACE_IDS: '1001, 1000001' },
    })

    expect(
      (await get('/v1/products', { token: 'us-preview-token' })).status,
    ).toBe(200)
    expect((await get('/v1/products')).status).toBe(200)
    expect(
      new Set(asked.storyblok.map(({ url }) => new URL(url).hostname)),
    ).toEqual(new Set(['api.storyblok.com', 'api-us.storyblok.com']))
  })

  test('a region without a space of the list is never asked', async () => {
    const { get, asked } = start()

    await get('/v1/products', { token: 'us-preview-token' })

    expect(asked.storyblok.map(({ url }) => new URL(url).hostname)).toEqual([
      'api.storyblok.com',
    ])
  })
})

describe('a check that passed', () => {
  test('is remembered for 5 minutes', async () => {
    vi.useFakeTimers()
    const { get, asked } = start()

    await get('/v1/products')
    vi.advanceTimersByTime(5 * 60_000 - 1)
    await get('/v1/categories')
    expect(asked.storyblok).toHaveLength(1)

    vi.advanceTimersByTime(1)
    await get('/v1/products')
    expect(asked.storyblok).toHaveLength(2)
  })

  test('is not remembered for another token', async () => {
    const { get } = start()

    await get('/v1/products')

    expect((await get('/v1/products', { token: 'public-token' })).status).toBe(
      401,
    )
  })

  test('is made once for requests that arrive together', async () => {
    const { get, asked } = start()

    await Promise.all([get('/v1/products'), get('/v1/categories')])

    expect(asked.storyblok).toHaveLength(1)
  })
})

test('a 403 of Storyblok is a refusal too', async () => {
  const { get } = start({
    storyblok: async () => new Response('{}', { status: 403 }),
  })

  expect(await codeOf(await get('/v1/products'))).toBe('access_denied')
})

test('no timer is left after a check, which would keep a process open', async () => {
  vi.useFakeTimers()

  await start().get('/v1/products')

  expect(vi.getTimerCount()).toBe(0)
})

describe('a token that Storyblok refuses', () => {
  test('is remembered for a minute, and then checked again', async () => {
    vi.useFakeTimers()
    let isEditor = false
    const { get, asked } = start({
      storyblok: async (request) =>
        isEditor
          ? answerStoryblok(request)
          : new Response('{}', { status: 401 }),
    })

    expect(await codeOf(await get('/v1/products'))).toBe('access_denied')
    isEditor = true
    vi.advanceTimersByTime(60_000 - 1)
    expect(await codeOf(await get('/v1/products'))).toBe('access_denied')
    expect(asked.storyblok).toHaveLength(1)

    vi.advanceTimersByTime(1)
    expect((await get('/v1/products')).status).toBe(200)
    expect(asked.storyblok).toHaveLength(2)
  })

  test('is asked once in each region, also when it is of another space', async () => {
    const { get, asked } = start({
      env: { STORYBLOK_SPACE_IDS: '1001,1000001' },
    })
    const token = 'other-preview-token'

    await Promise.all([
      get('/v1/products', { token }),
      get('/v1/products', { token }),
    ])
    await get('/v1/categories', { token })

    expect(asked.storyblok).toHaveLength(2)
  })

  test('is not another one that is refused', async () => {
    const { get, asked } = start()

    await get('/v1/products', { token: 'one' })
    await get('/v1/products', { token: 'other' })

    expect(asked.storyblok).toHaveLength(2)
  })

  test('takes the place of the oldest one, when 1000 are remembered', async () => {
    const { get, asked } = start()
    const refuse = (number: number) =>
      get('/v1/products', { token: `invented-${number}` })

    for (let number = 1; number <= 1001; number++) await refuse(number)
    await refuse(2)
    expect(asked.storyblok).toHaveLength(1001)

    await refuse(1)
    expect(asked.storyblok).toHaveLength(1002)
  })

  test('is no longer the oldest one, when it is refused again', async () => {
    vi.useFakeTimers()
    const { get, asked } = start()
    const refuse = (number: number) =>
      get('/v1/products', { token: `invented-${number}` })

    await refuse(1)
    await refuse(2)
    vi.advanceTimersByTime(60_000)
    await refuse(1)
    for (let number = 3; number <= 1001; number++) await refuse(number)
    expect(asked.storyblok).toHaveLength(1002)

    await refuse(1)
    expect(asked.storyblok).toHaveLength(1002)
  })
})

describe('when Storyblok does not answer', () => {
  test.each([
    ['the network fails', () => Promise.reject(new TypeError('fetch failed'))],
    ['it is down', async () => new Response('', { status: 500 })],
    ['it is busy', async () => new Response('', { status: 429 })],
    ['its answer is not JSON', async () => new Response('<html>')],
    ['its answer has no space', async () => Response.json({})],
    ['its answer is null', async () => Response.json(null)],
  ])(
    'because %s, the request is refused and can be tried again',
    async (_, storyblok) => {
      const { get, asked } = start({ storyblok })

      const response = await get('/v1/products')

      expect(response.status).toBe(503)
      expect(await codeOf(response)).toBe('storyblok_unavailable')
      expect(asked.centra).toEqual([])
    },
  )

  test('nothing is remembered, and the next request is checked', async () => {
    let isDown = true
    const { get, asked } = start({
      storyblok: async (request) =>
        isDown ? new Response('', { status: 500 }) : answerStoryblok(request),
    })

    expect((await get('/v1/products')).status).toBe(503)
    expect((await get('/v1/products')).status).toBe(503)
    expect(asked.storyblok).toHaveLength(2)

    isDown = false
    expect((await get('/v1/products')).status).toBe(200)
  })

  test('in 10 seconds, the request is refused', async () => {
    vi.useFakeTimers()
    const { get } = start({
      storyblok: ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        }),
    })

    const response = get('/v1/products')
    await vi.advanceTimersByTimeAsync(10_000)

    expect(await codeOf(await response)).toBe('storyblok_unavailable')
  })

  test('in one region, an editor of another one is accepted, and its own are not remembered as refused', async () => {
    let isDown = true
    const { get } = start({
      env: { STORYBLOK_SPACE_IDS: '1001,1000001' },
      storyblok: async (request) =>
        isDown && request.url.includes('api-us')
          ? new Response('', { status: 500 })
          : answerStoryblok(request),
    })
    const token = 'us-preview-token'

    expect((await get('/v1/products')).status).toBe(200)
    // The other region refuses it, and the one that has it didn't answer.
    expect((await get('/v1/products', { token })).status).toBe(503)

    isDown = false
    expect((await get('/v1/products', { token })).status).toBe(200)
  })
})

test('nobody is accepted when the list of spaces is missing or wrong', async () => {
  for (const STORYBLOK_SPACE_IDS of ['', 'all', '1001,x', '5000000']) {
    const { get, asked } = start({ env: { STORYBLOK_SPACE_IDS } })

    const response = await get('/v1/products')

    expect(response.status).toBe(500)
    expect(await codeOf(response)).toBe('misconfigured')
    expect(asked).toEqual({ storyblok: [], centra: [] })
  }
})

describe('a browser', () => {
  test('can ask from another origin, with the token in a header and no cookies', async () => {
    const { proxy, asked } = start()

    const response = await proxy(
      new Request('https://proxy.example.com/v1/products', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://plugins.storyblok.com',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'authorization',
        },
      }),
    )

    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET')
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe(
      'Authorization',
    )
    expect(response.headers.has('Access-Control-Allow-Credentials')).toBe(false)
    expect(asked).toEqual({ storyblok: [], centra: [] })
  })

  test.each(['/v1/products', '/v1/nothing'])(
    'can read the answer of %s, an error too',
    async (path) => {
      const { get } = start()

      for (const token of ['preview-token', 'unknown']) {
        const { headers } = await get(path, { token })
        expect(headers.get('Access-Control-Allow-Origin')).toBe('*')
        expect(headers.has('Set-Cookie')).toBe(false)
      }
    },
  )
})
