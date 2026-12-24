import type { ErrorBody, ErrorCode, Health } from 'sb-centra-proxy'
import { demoProxy } from './demo/proxy'
import { DEMO, type Options } from './options'

/** What the field says. Each one takes two lines at most, so it moves nothing. */
export const PROXY_PROBLEMS = {
  url: 'No proxy found. Ask your developer to check the option proxyUrl.',
  down: 'No proxy answers. Try again, or ask your developer to check proxyUrl.',
  denied:
    'The proxy refused access. Ask your developer to add this space to it.',
  token: 'There is no preview token. A space admin can create one in Settings.',
  qa: 'QA isn’t set up in the proxy. Ask your developer to add it.',
  unsupported:
    'This API has no bundles. Ask your developer to use the Storefront API.',
  settings:
    'The proxy isn’t set up right. Ask your developer to check its settings.',
  centra:
    'Centra doesn’t answer. Try again in a minute, or tell your developer.',
  storyblok: 'Storyblok didn’t confirm your access. Try again in a minute.',
  failed: 'The proxy failed. Try again in a minute, or tell your developer.',
  gone: 'Centra no longer returns it. It may be inactive, or in other markets.',
} as const

export type ProxyProblem = keyof typeof PROXY_PROBLEMS

const PROBLEM_OF: Record<ErrorCode, ProxyProblem> = {
  no_token: 'token',
  access_denied: 'denied',
  qa_not_set_up: 'qa',
  unsupported: 'unsupported',
  misconfigured: 'settings',
  centra_unauthorized: 'settings',
  centra_refused: 'settings',
  centra_unreachable: 'centra',
  centra_unexpected: 'centra',
  centra_busy: 'centra',
  storyblok_unavailable: 'storyblok',
  unknown_route: 'url',
  unknown_parameter: 'failed',
  invalid_parameter: 'failed',
  bundle_not_found: 'gone',
  method_not_allowed: 'failed',
  unexpected: 'failed',
}

/** Longer than the proxy waits for Storyblok and for Centra, one after the other. */
const LONGEST_ANSWER = 30_000

export class ProxyFailure extends Error {
  readonly problem: ProxyProblem

  constructor(problem: ProxyProblem) {
    super(PROXY_PROBLEMS[problem])
    this.problem = problem
  }
}

/** Why a request failed, also when the reason isn't one that is known. */
export const problemOf = (reason: unknown): ProxyProblem =>
  reason instanceof ProxyFailure ? reason.problem : 'failed'

/** Gets a path of the proxy, such as `products?limit=1`, or fails with a `ProxyFailure`. */
export type AskProxy = (path: string) => Promise<unknown>

/** The proxy of these options, or the invented one. */
export const connect = (
  {
    proxyUrl,
    environment,
  }: Required<Pick<Options, 'proxyUrl' | 'environment'>>,
  /** Read for each request, because Storyblok's token expires. */
  readToken: () => string | undefined,
): AskProxy => {
  if (proxyUrl === DEMO) return demoProxy
  const base = `${proxyUrl}${environment === 'qa' ? '/qa' : ''}/v1/`

  return async (path) => {
    const token = readToken()
    if (!token) throw new ProxyFailure('token')
    let response: Response
    let text: string
    try {
      response = await fetch(base + path, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        // The token is only for the address that the installer wrote.
        redirect: 'error',
        signal: AbortSignal.timeout(LONGEST_ANSWER),
      })
      text = await response.text()
    } catch {
      // Also when the address is wrong: another site refuses the header of the
      // token, and the browser only says that the request failed.
      throw new ProxyFailure('down')
    }

    const body = readJson(text)
    // The health answers with 503 when a setting is wrong, and still says the rest.
    if (body && (response.ok || 'supports' in body)) return body
    const { code } = (body as Partial<ErrorBody> | undefined)?.error ?? {}
    if (code) {
      // A proxy newer than the plugin can have other codes.
      const known = Object.hasOwn(PROBLEM_OF, code)
      throw new ProxyFailure(known ? PROBLEM_OF[code] : 'failed')
    }
    throw new ProxyFailure(response.status >= 500 ? 'down' : 'url')
  }
}

const readJson = (text: string): object | undefined => {
  try {
    const body: unknown = JSON.parse(text)
    return typeof body === 'object' && body !== null ? body : undefined
  } catch {
    return undefined
  }
}

/**
 * What keeps the editor from ordering bundles, if anything. The products prove
 * that the editor has access and that Centra answers. Only the health says what
 * the connection supports.
 */
export const checkProxy = async (
  proxy: AskProxy,
): Promise<ProxyProblem | undefined> => {
  const [products, health] = await Promise.allSettled([
    proxy('products?limit=1'),
    proxy('health'),
  ])
  if (products.status === 'rejected') return problemOf(products.reason)
  if (!Array.isArray((products.value as { items?: unknown }).items))
    return 'url'
  const supports =
    health.status === 'fulfilled'
      ? (health.value as Partial<Health>).supports
      : undefined
  return supports?.bundles === false ? 'unsupported' : undefined
}
