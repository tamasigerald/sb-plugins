// No token may be in a body, a header or a log, whatever fails.
import type { Catalogue } from 'sb-centra-client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  CENTRA_TOKEN,
  codeOf,
  EDITOR,
  ERRORS,
  env,
  QA_CENTRA_TOKEN,
  start,
} from '../test/world.ts'
import { createHandler } from './handler.ts'

const LOGS = ['debug', 'error', 'info', 'log', 'warn', 'trace'] as const
const SECRETS = [CENTRA_TOKEN, QA_CENTRA_TOKEN, EDITOR, 'example.com']

let logs: ReturnType<typeof vi.spyOn>[]
beforeEach(() => {
  logs = [
    ...LOGS.map((method) => vi.spyOn(console, method)),
    vi.spyOn(process.stdout, 'write'),
    vi.spyOn(process.stderr, 'write'),
  ]
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const expectNoSecrets = async (response: Response) => {
  // Before anything else can write.
  const written = JSON.stringify(logs.map((log) => log.mock.calls))
  const answer = JSON.stringify([...response.headers]) + (await response.text())
  for (const secret of SECRETS) {
    expect(answer).not.toContain(secret)
    expect(written).not.toContain(secret)
  }
}

test.each(Object.entries(ERRORS))(
  'the error %s has no token',
  async (code, fail) => {
    const response = await fail()

    expect(await codeOf(response.clone())).toBe(code)
    await expectNoSecrets(response)
  },
)

describe('when Centra repeats the token in', () => {
  const echo = `Bearer ${CENTRA_TOKEN} ${QA_CENTRA_TOKEN} is not valid`

  test.each<[string, number, () => Response]>([
    ['a 401', 502, () => new Response(echo, { status: 401, statusText: echo })],
    ['a 500', 502, () => new Response(echo, { status: 500 })],
    [
      'a 429',
      503,
      () =>
        new Response(echo, { status: 429, headers: { 'Retry-After': '60' } }),
    ],
    [
      'the error of a query',
      502,
      () => Response.json({ errors: [{ message: echo }] }),
    ],
    [
      'the address of a redirection',
      502,
      () =>
        new Response('', {
          status: 302,
          headers: { Location: `https://example.com/?token=${CENTRA_TOKEN}` },
        }),
    ],
    [
      'the error of the network',
      502,
      () => {
        throw new TypeError(echo, { cause: new Error(echo) })
      },
    ],
  ])('%s, nobody sees it', async (_, status, centra) => {
    const { get } = start({ centra: async () => centra() })

    for (const path of ['/v1/products', '/qa/v1/bundles/501']) {
      const response = await get(path)
      expect(response.status).toBe(status)
      await expectNoSecrets(response)
    }
    await expectNoSecrets(await get('/v1/health'))
  })
})

test('Centra asks to wait, and the answer says how long', async () => {
  const { get } = start({
    centra: async () =>
      new Response('', { status: 429, headers: { 'Retry-After': '60' } }),
  })

  const response = await get('/v1/products')

  expect(response.headers.get('Retry-After')).toBe('60')
  expect(await response.json()).toMatchObject({
    error: { code: 'centra_busy', retryAfter: 60 },
  })
})

test.each<[string, () => Response]>([
  [
    'an error of the network',
    () => {
      throw new TypeError(`GET ?token=${EDITOR} failed`, {
        cause: new Error(EDITOR),
      })
    },
  ],
  ['a 401', () => new Response(EDITOR, { status: 401 })],
  ['a 500', () => new Response(EDITOR, { status: 500 })],
  ['an answer that is not JSON', () => new Response(EDITOR)],
])(
  'when Storyblok repeats the token in %s, nobody sees it',
  async (_, storyblok) => {
    const { get } = start({ storyblok: async () => storyblok() })

    await expectNoSecrets(await get('/v1/products'))
  },
)

test.each([
  `/v1/products?token=${EDITOR}`,
  `/v1/products?${EDITOR}`,
  `/v1/products?page=${EDITOR}`,
  `/v1/bundles/${EDITOR}`,
  `/v1/${EDITOR}`,
])('a token that was sent in the URL is not repeated: %s', async (path) => {
  const { get } = start()

  const response = await get(path)

  expect(response.status).toBeGreaterThanOrEqual(400)
  await expectNoSecrets(response)
})

test('an error that nobody expected does not say what it was', async () => {
  start()
  const proxy = createHandler({
    env,
    basePath: '',
    adapters: {
      storefront: () =>
        ({
          supports: {},
          products: () => Promise.reject(new Error(CENTRA_TOKEN)),
        }) as unknown as Catalogue,
    },
  })

  const response = await proxy(
    new Request('https://proxy.test/v1/products', {
      headers: { Authorization: `Bearer ${EDITOR}` },
    }),
  )

  expect(response.status).toBe(500)
  await expectNoSecrets(response)
})

test('a right answer and the health have none', async () => {
  const { get } = start()

  await expectNoSecrets(await get('/v1/categories'))
  await expectNoSecrets(await get('/v1/health'))
  await expectNoSecrets(await get('/qa/v1/health'))
})
