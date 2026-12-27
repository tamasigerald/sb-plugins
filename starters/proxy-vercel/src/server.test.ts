import type { ErrorBody, Health } from 'sb-centra-proxy'
import { beforeEach, expect, test, vi } from 'vitest'

const REQUIRED = [
  'CENTRA_API',
  'CENTRA_ENDPOINT',
  'CENTRA_TOKEN',
  'STORYBLOK_SPACE_IDS',
]

/** Asks the server, started with only these variables. */
const ask = async (
  path: string,
  init?: RequestInit,
  env: Record<string, string> = {},
) => {
  for (const name of [
    ...REQUIRED,
    'CENTRA_MARKETS',
    'CENTRA_LANGUAGE',
    'QA_CENTRA_ENDPOINT',
    'QA_CENTRA_TOKEN',
  ]) {
    vi.stubEnv(name, env[name])
  }
  const { default: server } = await import('./server.ts')
  return server.fetch(new Request(`https://proxy.example.com${path}`, init))
}

const settings = {
  CENTRA_API: 'storefront',
  CENTRA_ENDPOINT: 'https://centra.example.com/api',
  CENTRA_TOKEN: 'centra-token',
  STORYBLOK_SPACE_IDS: '123456',
}

const readCode = async (response: Response) =>
  ((await response.json()) as ErrorBody).error.code

const outside = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.resetModules()
  outside.mockReset()
  vi.stubGlobal('fetch', outside)
})

test('the health names the variables that are missing', async () => {
  const response = await ask('/v1/health')
  const { problems } = (await response.json()) as Health

  expect(response.status).toBe(503)
  expect(problems.map(({ variable }) => variable).sort()).toEqual(REQUIRED)
})

test('a request without a token gets nothing, and asks nobody', async () => {
  const response = await ask('/v1/products', undefined, settings)

  expect(response.status).toBe(401)
  expect(await readCode(response)).toBe('no_token')
  expect(outside).not.toHaveBeenCalled()
})

test('a token that Storyblok refuses gets nothing from Centra', async () => {
  outside.mockImplementation(async () => new Response('{}', { status: 401 }))
  const response = await ask(
    '/v1/products',
    { headers: { Authorization: 'Bearer wrong' } },
    settings,
  )
  const asked = outside.mock.calls.map(
    ([input, init]) => new URL(new Request(input, init).url).hostname,
  )

  expect(response.status).toBe(401)
  expect(await readCode(response)).toBe('access_denied')
  expect(asked).not.toHaveLength(0)
  expect(asked).not.toContain('centra.example.com')
})

test('a browser may send the token of the editor', async () => {
  const response = await ask('/v1/products', { method: 'OPTIONS' }, settings)

  expect(response.status).toBe(204)
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  expect(response.headers.get('Access-Control-Allow-Headers')).toBe(
    'Authorization',
  )
})
