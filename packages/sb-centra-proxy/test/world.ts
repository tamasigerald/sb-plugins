// Storyblok and Centra, with invented spaces and an invented store. They answer
// instead of the network, as issue #16 found that the real ones do.
import { vi } from 'vitest'
import { answerStorefront } from '../../sb-centra-client/test/storefront-server.ts'
import { createProxy, type ErrorCode } from '../src/index.ts'

export const CENTRA_TOKEN = 'invented-centra-token'
export const QA_CENTRA_TOKEN = 'invented-qa-token'

export const env = {
  CENTRA_API: 'storefront',
  CENTRA_ENDPOINT: 'https://centra.example.com/api',
  CENTRA_TOKEN,
  QA_CENTRA_ENDPOINT: 'https://qa.centra.example.com/api',
  QA_CENTRA_TOKEN,
  STORYBLOK_SPACE_IDS: '1001,1002',
}

export type Env = Partial<Record<keyof typeof env, string>> & {
  CENTRA_MARKETS?: string
  CENTRA_LANGUAGE?: string
}

/** The spaces that each region of Storyblok has, by token. */
const REGIONS: Record<string, Record<string, number>> = {
  'api.storyblok.com': {
    'preview-token': 1001,
    'second-preview-token': 1002,
    // What the plugin of an editor who isn't an admin gets.
    sb_cpt_editor: 1001,
    'other-preview-token': 1003,
  },
  'api-us.storyblok.com': { 'us-preview-token': 1_000_001 },
}

/** Storyblok takes the public token only for what is published. */
const PUBLIC_TOKENS: Record<string, number> = { 'public-token': 1001 }

export const EDITOR = 'preview-token'

export const answerStoryblok = async (request: Request) => {
  const { hostname, pathname, searchParams } = new URL(request.url)
  const token = searchParams.get('token') ?? ''
  const id =
    REGIONS[hostname]?.[token] ??
    (searchParams.get('version') === 'draft' ? undefined : PUBLIC_TOKENS[token])
  if (pathname !== '/v2/cdn/spaces/me' || !id) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return Response.json({
    space: {
      id,
      name: 'Example space',
      domain: 'https://example.com/',
      version: 1767225600,
      language_codes: [],
    },
  })
}

/** QA has the same store, with other names. */
export const answerCentra = async (request: Request) => {
  const isQa = new URL(request.url).hostname.startsWith('qa.')
  const token = isQa ? QA_CENTRA_TOKEN : CENTRA_TOKEN
  if (request.headers.get('Authorization') !== `Bearer ${token}`) {
    return new Response('', { status: 401 })
  }
  const answer = await answerStorefront(request)
  return isQa
    ? new Response((await answer.text()).replaceAll('Example', 'QA example'))
    : answer
}

type Answer = (request: Request) => Promise<Response>

/** A proxy and what it asks to each service. */
export const start = ({
  env: changes = {},
  basePath,
  storyblok = answerStoryblok,
  centra = answerCentra,
}: {
  env?: Env
  basePath?: string
  storyblok?: Answer
  centra?: Answer
} = {}) => {
  const asked = { storyblok: [] as Request[], centra: [] as Request[] }
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const isStoryblok = new URL(request.url).hostname.includes('storyblok')
    asked[isStoryblok ? 'storyblok' : 'centra'].push(request.clone())
    return (isStoryblok ? storyblok : centra)(request)
  })
  const proxy = createProxy({ env: { ...env, ...changes }, basePath })

  return {
    asked,
    proxy,
    /** Asks as an editor, unless another token is given. `null` sends no token. */
    get: (
      path: string,
      {
        token = EDITOR,
        method,
      }: { token?: string | null; method?: string } = {},
    ) =>
      proxy(
        new Request(`https://proxy.example.com${path}`, {
          method,
          headers: token === null ? {} : { Authorization: `Bearer ${token}` },
        }),
      ),
  }
}

type Proxy = ReturnType<typeof start>

/** How many requests of a space can reach Centra in a minute, through the Storefront API. */
export const MOST_REQUESTS = 1000

/** Asks for something else each time, until the space has to wait. */
export const reachLimit = async ({ get }: Pick<Proxy, 'get'>, prefix = '') => {
  for (let page = 1; page <= MOST_REQUESTS + 1; page++) {
    const path = `${prefix}/v1/categories?limit=1&page=${page}`
    if ((await get(path)).status === 429) return
  }
  throw new Error('The space never has to wait')
}

export const codeOf = async (response: Response) =>
  ((await response.json()) as { error?: { code: string } }).error?.code

const failing = (centra: () => Response) => () =>
  start({ centra: async () => centra() }).get('/v1/products')

/** A request that gets each error. What fails has the tokens in it, when it can. */
export const ERRORS: Record<ErrorCode, () => Promise<Response>> = {
  unknown_parameter: () => start().get(`/v1/products?${EDITOR}=${EDITOR}`),
  invalid_parameter: () => start().get(`/v1/products?page=${EDITOR}`),
  no_token: () => start().get(`/v1/products?token=${EDITOR}`, { token: null }),
  access_denied: () =>
    start().get('/v1/products', { token: 'other-preview-token' }),
  unknown_route: () => start().get(`/v1/${EDITOR}`),
  bundle_not_found: () => start().get('/v1/bundles/999'),
  method_not_allowed: () => start().get('/v1/products', { method: 'POST' }),
  too_many_requests: async () => {
    const proxy = start()
    await reachLimit(proxy)
    return proxy.get('/v1/products')
  },
  misconfigured: () =>
    start({
      env: {
        CENTRA_TOKEN: `${CENTRA_TOKEN} with spaces`,
        CENTRA_ENDPOINT: 'http://centra.example.com',
      },
    }).get('/v1/products'),
  unexpected: failing(() =>
    Response.json({
      data: {
        displayItems: {
          list: [{ name: CENTRA_TOKEN }],
          pagination: { total: 1 },
        },
        markets: [],
      },
    }),
  ),
  qa_not_set_up: () =>
    start({
      env: { QA_CENTRA_ENDPOINT: undefined, QA_CENTRA_TOKEN: undefined },
    }).get('/qa/v1/products'),
  unsupported: () =>
    start({
      centra: async (request) => {
        const answer = (await (await answerCentra(request)).json()) as {
          data: { displayItems: { filters: unknown[] } }
        }
        answer.data.displayItems.filters = []
        return Response.json(answer)
      },
    }).get('/v1/products?brands=5'),
  centra_unreachable: failing(() => {
    throw new TypeError(CENTRA_TOKEN)
  }),
  centra_unauthorized: failing(
    () => new Response(CENTRA_TOKEN, { status: 401 }),
  ),
  centra_refused: failing(() =>
    Response.json({ errors: [{ message: CENTRA_TOKEN }] }),
  ),
  centra_unexpected: failing(() => new Response(CENTRA_TOKEN, { status: 500 })),
  centra_busy: failing(
    () =>
      new Response(CENTRA_TOKEN, {
        status: 429,
        headers: { 'Retry-After': '60' },
      }),
  ),
  storyblok_unavailable: () =>
    start({
      storyblok: async () => new Response(EDITOR, { status: 500 }),
    }).get('/v1/products'),
}
