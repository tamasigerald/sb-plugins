import { CatalogueError, type CatalogueErrorCode } from '../error.ts'
import type { TypedDocumentString } from './generated/graphql.ts'

/** How long Centra can take to answer, in milliseconds. */
const LONGEST_ANSWER = 10_000

/** How long a request can wait when Centra is busy, in seconds, in all its attempts. */
const LONGEST_WAIT = 10

const sleep = (seconds: number) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000))

/** The seconds that Centra asks to wait: a number, or the date when they end. */
const secondsToWait = ({ headers }: Response) => {
  const value = headers.get('Retry-After')?.trim() ?? ''
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - Date.now()) / 1000)
  return Number.isNaN(seconds) ? 1 : Math.max(1, seconds)
}

const checkSettings = (endpoint: string, token: string) => {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw new TypeError(
      "The endpoint of Centra's Storefront API must be a URL that starts with https:// and has no password",
    )
  }
  // `fetch` would refuse it too, with an error that repeats it.
  if (!/^[\x21-\x7e]+$/.test(token)) {
    throw new TypeError(
      "The token of Centra's Storefront API is empty, or has a space or a character that a token can't have",
    )
  }
}

const hasUserErrors = (part: unknown) =>
  (part as { userErrors?: unknown[] } | null)?.userErrors?.length

type Answer<Result> = { data?: Result | null; errors?: unknown[] } | null

/**
 * Sends queries to the Storefront API. Nothing that Centra or `fetch` writes
 * goes into an error, because it can repeat the token: only the HTTP status and
 * the trace ID, which is created here.
 */
export const createRequest = ({
  endpoint,
  token,
}: {
  endpoint: string
  token: string
}) => {
  checkSettings(endpoint, token)

  return async <Result extends object, Variables>(
    document: TypedDocumentString<Result, Variables>,
    variables: Variables,
  ): Promise<Result> => {
    // Centra finds a request in its logs by this ID, in the W3C Trace Context format.
    const traceId = crypto.randomUUID().replaceAll('-', '')
    const fail = (
      code: CatalogueErrorCode,
      message: string,
      details: { status?: number; retryAfter?: number } = {},
    ) =>
      new CatalogueError(code, `${message} (trace ${traceId})`, {
        ...details,
        traceId,
      })

    const send = async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), LONGEST_ANSWER)
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
            traceparent: `00-${traceId}-${traceId.slice(0, 16)}-01`,
          },
          body: JSON.stringify({ query: document.toString(), variables }),
          cache: 'no-store',
          redirect: 'manual',
          signal: controller.signal,
        })
        return { response, body: await response.text() }
      } catch {
        throw fail(
          'unreachable',
          "Centra didn't answer. Check the endpoint, or try again later",
        )
      } finally {
        clearTimeout(timer)
      }
    }

    for (let waited = 0; ; ) {
      const { response, body } = await send()
      const { ok, status } = response

      if (status === 429) {
        const retryAfter = secondsToWait(response)
        if (waited + retryAfter > LONGEST_WAIT) {
          throw fail('busy', `Centra is busy. Ask again in ${retryAfter} s`, {
            status,
            retryAfter,
          })
        }
        await sleep(retryAfter)
        waited += retryAfter
        continue
      }
      if (status === 401 || status === 403) {
        throw fail('unauthorized', "Centra didn't accept the token", { status })
      }

      let answer: Answer<Result> = null
      try {
        answer = JSON.parse(body)
      } catch {
        // It isn't Centra's API that answers, or it is down.
      }
      if (!ok || !(answer?.data || answer?.errors?.length)) {
        throw fail(
          'unexpected',
          `Centra answered with something that isn't its catalogue (HTTP ${status}). Check the endpoint, or try again later`,
          { status },
        )
      }
      if (
        !answer.data ||
        answer.errors?.length ||
        Object.values(answer.data).some(hasUserErrors)
      ) {
        throw fail(
          'refused',
          'Centra refused the query. Check that the token is the one in no-session mode',
          { status },
        )
      }
      return answer.data
    }
  }
}
