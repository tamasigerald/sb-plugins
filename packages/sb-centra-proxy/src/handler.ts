import { CatalogueError, type CatalogueErrorCode } from 'sb-centra-client'
import { createAccessCheck } from './access.ts'
import { createCache } from './cache.ts'
import { type ErrorBody, ProxyError } from './error.ts'
import { createHealthCheck } from './health.ts'
import { createLimit } from './limit.ts'
import { readQuery } from './parameters.ts'
import { findRoute, type Question } from './routes.ts'
import {
  type Adapters,
  type Connection,
  type Environment,
  readSettings,
  type Variables,
} from './settings.ts'

/** How many answers are remembered. Each search and each page is one. */
const MOST_ANSWERS = 500

const HEADERS = {
  // A cache outside the proxy would give the answer without checking the token.
  // The second one is for a CDN, which can have rules that ignore the first.
  'Cache-Control': 'private, no-store',
  'CDN-Cache-Control': 'no-store',
  // A plugin asks from Storyblok's address or from a local one. An origin
  // doesn't prove who asks: the token does. With `*`, no browser sends cookies.
  'Access-Control-Allow-Origin': '*',
}

const PREFLIGHT_HEADERS = {
  ...HEADERS,
  'Access-Control-Allow-Methods': 'GET',
  'Access-Control-Allow-Headers': 'Authorization',
  'Access-Control-Max-Age': '86400',
}

const CENTRA_STATUS: Record<CatalogueErrorCode, number> = {
  unreachable: 502,
  unauthorized: 502,
  refused: 502,
  unexpected: 502,
  busy: 503,
  unsupported: 501,
}

/** The errors of the catalogue have no text from Centra, so they can be shown. */
const toProxyError = (error: unknown): ProxyError => {
  if (error instanceof ProxyError) return error
  if (error instanceof CatalogueError) {
    const { code, message, filters, retryAfter, traceId } = error
    return new ProxyError(
      CENTRA_STATUS[code],
      code === 'unsupported' ? code : `centra_${code}`,
      message,
      { filters, retryAfter, traceId },
    )
  }
  return new ProxyError(500, 'unexpected', 'The proxy failed')
}

const toResponse = (error: unknown) => {
  const { status, code, message, details } = toProxyError(error)
  const body: ErrorBody = { error: { code, message, ...details } }
  return Response.json(body, {
    status,
    headers: {
      ...HEADERS,
      ...(status === 401 && { 'WWW-Authenticate': 'Bearer' }),
      ...(status === 405 && { Allow: 'GET, OPTIONS' }),
      ...(details.retryAfter && { 'Retry-After': String(details.retryAfter) }),
    },
  })
}

/**
 * `path` is what comes after `/v1/`, without a slash at the end: a Next.js store
 * with `trailingSlash` adds one. It is empty when the address has no `/v1/`.
 */
const readPath = ({ pathname }: URL, base: string) => {
  const ours = pathname.startsWith(base) ? pathname.slice(base.length) : ''
  const [, qa, path = ''] = /^(\/qa)?\/v1\/(.+?)\/?$/.exec(ours) ?? []
  const environment: Environment = qa ? 'qa' : 'production'
  return { environment, path }
}

const getCatalogue = (
  { createCatalogue, problems, isEmpty }: Connection,
  environment: Environment,
  onRequest: () => void,
) => {
  if (createCatalogue) return createCatalogue(onRequest)
  if (environment === 'qa' && isEmpty) {
    throw new ProxyError(
      501,
      'qa_not_set_up',
      "QA isn't set up in this proxy. It needs QA_CENTRA_ENDPOINT and QA_CENTRA_TOKEN",
    )
  }
  const variables = problems.map(({ variable }) => variable)
  throw new ProxyError(
    500,
    'misconfigured',
    `These variables of the proxy are missing or wrong: ${variables.join(', ')}`,
    { variables },
  )
}

const checkSupport = (
  { needs }: Question,
  { supports }: Pick<Connection, 'supports'>,
) => {
  const features = needs.filter((feature) => !supports?.[feature])
  if (features.length > 0) {
    throw new ProxyError(
      501,
      'unsupported',
      `The Centra API of this proxy doesn't support: ${features.join(', ')}`,
      { features },
    )
  }
}

export type HandlerOptions = {
  env: Variables
  basePath: string
  adapters: Adapters
}

export const createHandler = ({ env, basePath, adapters }: HandlerOptions) => {
  const settings = readSettings(env, adapters)
  const checkAccess = createAccessCheck(settings.spaces.list)
  const checkHealth = createHealthCheck(settings)
  const remember = createCache<object | null>(MOST_ANSWERS)
  const countRequest = createLimit()
  const base = basePath
    .split('/')
    .filter(Boolean)
    .map((part) => `/${part}`)
    .join('')

  const answer = async (request: Request) => {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: PREFLIGHT_HEADERS })
    }
    if (request.method !== 'GET') {
      throw new ProxyError(405, 'method_not_allowed', 'It only answers to GET')
    }
    const url = new URL(request.url)
    const { environment, path } = readPath(url, base)
    // It is open, because whoever sets the proxy up has no editor's token.
    if (path === 'health') {
      readQuery(url.searchParams, {})
      const health = await checkHealth(environment)
      return Response.json(health, {
        status: health.ok ? 200 : 503,
        headers: HEADERS,
      })
    }
    const readQuestion = findRoute(path)
    if (!readQuestion) {
      throw new ProxyError(404, 'unknown_route', 'The proxy has no such path')
    }

    // Nothing below is for someone who isn't an editor.
    const space = await checkAccess(request)

    const connection = settings[environment]
    // One read can send many requests to Centra, and each of them counts.
    const catalogue = getCatalogue(connection, environment, () =>
      countRequest(`${environment} ${space}`, connection.api),
    )
    const question = readQuestion(url.searchParams)
    checkSupport(question, connection)
    const { key, seconds, fresh, read } = question
    const body = await remember({
      key: `${environment} ${key}`,
      seconds,
      fresh,
      read: () => read(catalogue),
      // The limit of their space. Centra's errors are of another class.
      isOnlyTheirs: (error) => error instanceof ProxyError,
    })
    if (!body) {
      throw new ProxyError(
        404,
        'bundle_not_found',
        "Centra has no bundle with that ID, or doesn't show it",
      )
    }
    return Response.json(body, { headers: HEADERS })
  }

  return async (request: Request): Promise<Response> => {
    try {
      return await answer(request)
    } catch (error) {
      return toResponse(error)
    }
  }
}
