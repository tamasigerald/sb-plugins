import type { ErrorBody, ErrorCode } from 'sb-centra-proxy'
import type { ProxyAddress } from './centra-options'
import { DEMO } from './centra-options'

/**
 * What the field says. Each one takes two lines at most, so it moves nothing. A
 * plugin adds its own text for what Centra's API doesn't support.
 */
export const PROXY_PROBLEMS = {
  url: 'No proxy found. Ask your developer to check the option proxyUrl.',
  down: 'No proxy answers. Try again, or ask your developer to check proxyUrl.',
  denied:
    'The proxy refused access. Ask your developer to add this space to it.',
  token: 'There is no preview token. A space admin can create one in Settings.',
  qa: 'QA isn’t set up in the proxy. Ask your developer to add it.',
  settings:
    'The proxy isn’t set up right. Ask your developer to check its settings.',
  centra:
    'Centra doesn’t answer. Try again in a minute, or tell your developer.',
  busy: 'Too many requests. Try again in a minute.',
  storyblok: 'Storyblok didn’t confirm your access. Try again in a minute.',
  failed: 'The proxy failed. Try again in a minute, or tell your developer.',
  gone: 'Centra no longer returns it.',
} as const

/** The ones that are the same in every plugin. */
export type CommonProblem = keyof typeof PROXY_PROBLEMS
export type ProxyProblem = CommonProblem | 'unsupported'

export const isCommonProblem = (value: unknown): value is CommonProblem =>
  typeof value === 'string' && Object.hasOwn(PROXY_PROBLEMS, value)

/** Over a list that was already loaded, where there is only one line. */
export const STOPPED: Record<ProxyProblem, string> = {
  down: 'The proxy stopped answering.',
  centra: 'Centra stopped answering.',
  busy: 'Too many requests.',
  storyblok: 'Storyblok stopped answering.',
  denied: 'The proxy refused access.',
  failed: 'The proxy failed.',
  gone: 'Centra no longer returns it.',
  // Trying again doesn't correct these, so they say who can.
  token: 'No preview token. Ask a space admin.',
  url: 'No proxy found. Ask your developer.',
  qa: 'QA isn’t set up. Ask your developer.',
  settings: 'Wrong proxy setup. Ask your developer.',
  unsupported: 'Not supported here. Ask your developer.',
}

const FOR_OTHERS: ProxyProblem[] = [
  'token',
  'url',
  'qa',
  'settings',
  'unsupported',
]

/** Whether trying again can correct it, without anyone else. */
export const canTryAgain = (problem: ProxyProblem) =>
  !FOR_OTHERS.includes(problem)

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
  too_many_requests: 'busy',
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
    super(`The proxy can't be used: ${problem}`)
    this.problem = problem
  }
}

/** Why a request failed, also when the reason isn't one that is known. */
export const problemOf = (reason: unknown): ProxyProblem =>
  reason instanceof ProxyFailure ? reason.problem : 'failed'

/** Gets a path of the proxy, such as `products?limit=1`, or fails with a `ProxyFailure`. */
export type AskProxy = (path: string) => Promise<unknown>

/** The proxy at this address, or the invented one of the plugin. */
export const connect = (
  { proxyUrl, environment }: ProxyAddress,
  /** Read for each request, because Storyblok's token expires. */
  readToken: () => string | undefined,
  demo: AskProxy,
): AskProxy => {
  if (proxyUrl === DEMO) return demo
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
