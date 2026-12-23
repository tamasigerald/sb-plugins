import { afterEach, describe, expect, test, vi } from 'vitest'
import { answerStorefront } from '../../sb-centra-client/test/storefront-server.ts'
import { answerCentra, type Env, start } from '../test/world.ts'
import type { Health, Problem } from './index.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const EVERYTHING = {
  bundles: true,
  brands: true,
  collections: true,
  productMarkets: true,
  attributes: true,
  prices: true,
}

/** Nobody has a token when the proxy is being set up. */
const healthOf = async (
  path: string,
  options: Parameters<typeof start>[0] = {},
) => {
  const response = await start(options).get(path, { token: null })
  const text = await response.text()
  return { status: response.status, text, body: JSON.parse(text) as Health }
}

test.each(['/v1/health', '/qa/v1/health'])(
  '%s says that everything is right, and what the connection supports',
  async (path) => {
    const { status, body } = await healthOf(path)

    expect(status).toBe(200)
    expect(body).toEqual({ ok: true, problems: [], supports: EVERYTHING })
  },
)

test.each<[string, string, Env]>([
  ['/v1/health', 'CENTRA_API', { CENTRA_API: undefined }],
  ['/v1/health', 'CENTRA_ENDPOINT', { CENTRA_ENDPOINT: undefined }],
  ['/v1/health', 'CENTRA_TOKEN', { CENTRA_TOKEN: undefined }],
  ['/v1/health', 'CENTRA_TOKEN', { CENTRA_TOKEN: ' ' }],
  ['/v1/health', 'STORYBLOK_SPACE_IDS', { STORYBLOK_SPACE_IDS: undefined }],
  ['/qa/v1/health', 'CENTRA_API', { CENTRA_API: '' }],
  ['/qa/v1/health', 'QA_CENTRA_ENDPOINT', { QA_CENTRA_ENDPOINT: undefined }],
  ['/qa/v1/health', 'QA_CENTRA_TOKEN', { QA_CENTRA_TOKEN: undefined }],
  ['/qa/v1/health', 'STORYBLOK_SPACE_IDS', { STORYBLOK_SPACE_IDS: '' }],
])('%s says that %s is missing', async (path, variable, env) => {
  const { status, body } = await healthOf(path, { env })

  expect(status).toBe(503)
  expect(body.ok).toBe(false)
  expect(body.problems).toEqual([
    { variable, problem: 'missing', message: expect.any(String) },
  ])
})

test.each<[string, string, string]>([
  ['/v1/health', 'CENTRA_API', 'secret-api'],
  ['/v1/health', 'CENTRA_API', 'checkout'],
  ['/v1/health', 'CENTRA_API', 'constructor'],
  ['/v1/health', 'CENTRA_ENDPOINT', 'secret-address'],
  ['/v1/health', 'CENTRA_ENDPOINT', 'http://secret.example.com/api'],
  ['/v1/health', 'CENTRA_ENDPOINT', 'https://user:secret@example.com/api'],
  ['/v1/health', 'CENTRA_TOKEN', 'secret token'],
  ['/v1/health', 'STORYBLOK_SPACE_IDS', 'secret-space'],
  ['/v1/health', 'STORYBLOK_SPACE_IDS', '1001,secret-space'],
  ['/v1/health', 'STORYBLOK_SPACE_IDS', '1001,'],
  ['/v1/health', 'STORYBLOK_SPACE_IDS', '98765432'],
  ['/v1/health', 'CENTRA_MARKETS', 'secret-market'],
  ['/v1/health', 'CENTRA_MARKETS', '1,98765432109'],
  ['/v1/health', 'CENTRA_MARKETS', '0'],
  ['/v1/health', 'CENTRA_LANGUAGE', 'secret language'],
  ['/qa/v1/health', 'QA_CENTRA_ENDPOINT', 'secret-address'],
  ['/qa/v1/health', 'QA_CENTRA_TOKEN', 'secret token'],
  ['/qa/v1/health', 'CENTRA_MARKETS', 'secret-market'],
])(
  '%s says that %s is wrong and never its value, %s',
  async (path, variable, value) => {
    const { status, body, text } = await healthOf(path, {
      env: { [variable]: value },
    })

    expect(status).toBe(503)
    expect(body.problems).toEqual([
      { variable, problem: 'wrong', message: expect.any(String) },
    ])
    expect(text).not.toContain('secret')
    expect(text).not.toContain('98765432')
  },
)

test('every problem is in the same answer', async () => {
  const { body } = await healthOf('/v1/health', {
    env: {
      CENTRA_API: '',
      CENTRA_ENDPOINT: '',
      CENTRA_TOKEN: '',
      STORYBLOK_SPACE_IDS: '',
      CENTRA_MARKETS: 'all',
      CENTRA_LANGUAGE: '?',
    },
  })

  expect(body.problems.map(({ variable }) => variable).toSorted()).toEqual([
    'CENTRA_API',
    'CENTRA_ENDPOINT',
    'CENTRA_LANGUAGE',
    'CENTRA_MARKETS',
    'CENTRA_TOKEN',
    'STORYBLOK_SPACE_IDS',
  ])
  expect(body.supports).toBeNull()
})

test('each environment only has its own problems', async () => {
  const env = {
    QA_CENTRA_ENDPOINT: undefined,
    QA_CENTRA_TOKEN: undefined,
  }

  expect((await healthOf('/v1/health', { env })).status).toBe(200)
  const { status, body } = await healthOf('/qa/v1/health', { env })
  expect(status).toBe(503)
  expect(body.problems.map(({ variable }) => variable)).toEqual([
    'QA_CENTRA_ENDPOINT',
    'QA_CENTRA_TOKEN',
  ])
  expect(body.supports).toEqual(EVERYTHING)
})

describe('what only Centra knows', () => {
  test.each<[string, string, Problem['problem'], () => Promise<Response>]>([
    [
      'the token is not accepted',
      'CENTRA_TOKEN',
      'wrong',
      async () => new Response('', { status: 401 }),
    ],
    [
      'nothing answers at the address',
      'CENTRA_ENDPOINT',
      'unconfirmed',
      () => Promise.reject(new TypeError('fetch failed')),
    ],
    [
      'Centra is down',
      'CENTRA_ENDPOINT',
      'unconfirmed',
      async () => new Response('', { status: 500 }),
    ],
    [
      'Centra answers without the list',
      'CENTRA_ENDPOINT',
      'unconfirmed',
      async () => Response.json({ data: { categories: null } }),
    ],
    [
      'Centra is busy',
      'CENTRA_ENDPOINT',
      'unconfirmed',
      async () =>
        new Response('', { status: 429, headers: { 'Retry-After': '60' } }),
    ],
    [
      'the answer of Centra breaks the client',
      'CENTRA_ENDPOINT',
      'unconfirmed',
      async () =>
        Response.json({
          data: { categories: { list: [null], pagination: { total: 1 } } },
        }),
    ],
    [
      'what answers at the address is not Centra',
      'CENTRA_ENDPOINT',
      'wrong',
      async () => new Response('<html>', { status: 404 }),
    ],
  ])('is a problem when %s', async (_, variable, problem, centra) => {
    for (const [path, name] of [
      ['/v1/health', variable],
      ['/qa/v1/health', `QA_${variable}`],
    ] as const) {
      const { status, body } = await healthOf(path, { centra })

      expect(status).toBe(503)
      expect(body.problems).toEqual([
        { variable: name, problem, message: expect.any(String) },
      ])
    }
  })

  test('is asked in each environment', async () => {
    const { get } = start({
      centra: async (request) =>
        request.url.includes('qa.')
          ? new Response('', { status: 401 })
          : answerCentra(request),
    })

    expect((await get('/v1/health')).status).toBe(200)
    expect((await get('/qa/v1/health')).status).toBe(503)
  })

  test('is a problem when the token is in session mode', async () => {
    const { body } = await healthOf('/v1/health', {
      centra: (request) => answerStorefront(request, { mode: 'SESSION' }),
    })

    expect(body.problems).toEqual([
      {
        variable: 'CENTRA_TOKEN',
        problem: 'wrong',
        message: expect.any(String),
      },
    ])
  })

  test.each<[string, Env, string[]]>([
    [
      '/v1/health',
      { CENTRA_LANGUAGE: 'sv' },
      ['CENTRA_TOKEN', 'CENTRA_LANGUAGE'],
    ],
    [
      '/v1/health',
      { CENTRA_MARKETS: '1', CENTRA_LANGUAGE: ' ' },
      ['CENTRA_TOKEN', 'CENTRA_MARKETS'],
    ],
    [
      '/qa/v1/health',
      { CENTRA_MARKETS: '1', CENTRA_LANGUAGE: 'sv' },
      ['QA_CENTRA_TOKEN', 'CENTRA_MARKETS', 'CENTRA_LANGUAGE'],
    ],
  ])(
    'can be any of the settings of the query that Centra refuses: %s with %o',
    async (path, env, variables) => {
      const { status, body } = await healthOf(path, {
        env,
        centra: async () =>
          Response.json({ data: { categories: { userErrors: [{}] } } }),
      })

      expect(status).toBe(503)
      expect(body.problems).toEqual(
        variables.map((variable) => ({
          variable,
          problem: 'unconfirmed',
          message: expect.any(String),
        })),
      )
    },
  )

  test.each<[string, Env, string[]]>([
    ['a language that it has', { CENTRA_LANGUAGE: 'sv' }, []],
    ['its language in capital letters', { CENTRA_LANGUAGE: 'SV' }, []],
    ['markets that it has', { CENTRA_MARKETS: '1, 3' }, []],
    ['another language', { CENTRA_LANGUAGE: 'zz' }, ['CENTRA_LANGUAGE']],
    ['another market', { CENTRA_MARKETS: '98765' }, ['CENTRA_MARKETS']],
    [
      'another market among its own',
      { CENTRA_MARKETS: '1,98765', CENTRA_LANGUAGE: 'sv' },
      ['CENTRA_MARKETS'],
    ],
    [
      'another market and another language',
      { CENTRA_MARKETS: '98765', CENTRA_LANGUAGE: 'zz' },
      ['CENTRA_MARKETS', 'CENTRA_LANGUAGE'],
    ],
  ])(
    'is whether the store has the markets and the language: %s',
    async (_, env, variables) => {
      for (const path of ['/v1/health', '/qa/v1/health']) {
        const { status, body, text } = await healthOf(path, { env })

        expect(status).toBe(variables.length > 0 ? 503 : 200)
        expect(body.problems).toEqual(
          variables.map((variable) => ({
            variable,
            problem: 'wrong',
            message: expect.any(String),
          })),
        )
        expect(text).not.toMatch(/zz|98765/)
      }
    },
  )

  test('is not that a language is right when Centra stops answering', async () => {
    let answers = 0
    const { body } = await healthOf('/v1/health', {
      env: { CENTRA_LANGUAGE: 'zz' },
      centra: async (request) =>
        ++answers === 1
          ? answerCentra(request)
          : new Response('', { status: 500 }),
    })

    expect(body.problems).toMatchObject([
      { variable: 'CENTRA_ENDPOINT', problem: 'unconfirmed' },
    ])
  })

  test('is only the token when Centra does not accept it, whatever else is set', async () => {
    const { body } = await healthOf('/v1/health', {
      env: { CENTRA_MARKETS: '1', CENTRA_LANGUAGE: 'sv' },
      centra: async () => new Response('', { status: 401 }),
    })

    expect(body.problems).toMatchObject([
      { variable: 'CENTRA_TOKEN', problem: 'wrong' },
    ])
  })

  test('is asked once a minute at most, because anyone can ask for the health', async () => {
    vi.useFakeTimers()
    let isDown = true
    const { get, asked } = start({
      centra: async (request) =>
        isDown ? new Response('', { status: 401 }) : answerCentra(request),
    })

    expect((await get('/v1/health')).status).toBe(503)
    isDown = false
    vi.advanceTimersByTime(59_999)
    expect((await get('/v1/health')).status).toBe(503)
    expect(asked.centra).toHaveLength(1)

    vi.advanceTimersByTime(1)
    expect((await get('/v1/health')).status).toBe(200)
    expect(asked.centra).toHaveLength(2)
  })
})

test('it has no data of the store and never asks Storyblok', async () => {
  const { get, asked } = start()

  const text = await (await get('/v1/health', { token: null })).text()

  expect(text).not.toMatch(/Category|North|1001/)
  expect(asked.storyblok).toEqual([])
})

test('it has no parameters', async () => {
  const { get } = start()

  const response = await get('/v1/health?fresh=true', { token: null })

  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({
    error: {
      code: 'unknown_parameter',
      message: 'This path has no parameters',
    },
  })
})
