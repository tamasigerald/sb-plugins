// Storyblok and Centra, with invented spaces and an invented store. They answer
// instead of the network, as issue #16 found that the real ones do.
import { vi } from 'vitest'
import { answerStorefront } from '../../sb-centra-client/test/storefront-server.ts'
import { createProxy } from '../src/index.ts'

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
    // What the plugin of a user who isn't an admin gets.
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

export const codeOf = async (response: Response) =>
  ((await response.json()) as { error?: { code: string } }).error?.code
