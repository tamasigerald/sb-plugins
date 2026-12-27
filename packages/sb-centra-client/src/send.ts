// How a request reaches Centra, whichever API it is for.
import type { ProductFilter } from './catalogue.ts'
import { CatalogueError, type CatalogueErrorCode } from './error.ts'

/** How long Centra can take to answer, in milliseconds. */
const LONGEST_ANSWER = 10_000

/** How long a request can wait when Centra is busy, in seconds, in all its attempts. */
const LONGEST_WAIT = 10

const sleep = (seconds: number) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000))

/** The seconds that Centra asks to wait: a number, or the date when they end. */
const secondsToWait = ({ headers }: Response) => {
  const value = headers.get('Retry-After') ?? ''
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - Date.now()) / 1000)
  return Number.isNaN(seconds) ? 1 : Math.max(1, seconds)
}

const checkSettings = (api: string, endpoint: string, token: string) => {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw new TypeError(
      `The endpoint of Centra's ${api} must be a URL that starts with https:// and has no password`,
    )
  }
  // `fetch` would refuse it too, with an error that repeats it.
  if (!/^[\x21-\x7e]+$/.test(token)) {
    throw new TypeError(
      `The token of Centra's ${api} is empty, or has a space or a character that a token can't have`,
    )
  }
}

/** Centra's answer, whatever its status. A 429 isn't one: it is asked again. */
export type Answer = {
  ok: boolean
  status: number
  /** `undefined` when it isn't JSON. */
  json: unknown
  /** An error with the trace ID of the request. Its message can't have text from Centra. */
  fail: (
    code: CatalogueErrorCode,
    message: string,
    details?: { filters?: ProductFilter[] },
  ) => CatalogueError
}

/** The error of an answer that Centra's catalogue wouldn't give. */
export const notCatalogue = ({ status, fail }: Answer) =>
  fail(
    'unexpected',
    `Centra answered with something that isn't its catalogue (HTTP ${status}). Check the endpoint, or try again later`,
  )

/**
 * Sends requests to one of Centra's APIs. Nothing that Centra or `fetch` writes
 * goes into an error, because it can repeat the token: only the HTTP status and
 * the trace ID, which is created here.
 */
export const createSender = ({
  api,
  endpoint,
  token,
  toHeaders,
  onRequest,
}: {
  /** Its name, for the errors of its settings. */
  api: string
  endpoint: string
  token: string
  /** The API's own headers, one of them with the ID by which Centra finds the request in its logs. */
  toHeaders: (traceId: string) => Record<string, string>
  /** Called before each request, also when Centra was busy and it is sent again. */
  onRequest?: () => void
}) => {
  checkSettings(api, endpoint, token)

  return async (
    url: string,
    { method, body }: { method: 'GET' | 'POST'; body?: object },
  ): Promise<Answer> => {
    const traceId = crypto.randomUUID().replaceAll('-', '')
    const fail = (
      code: CatalogueErrorCode,
      message: string,
      details: {
        status?: number
        retryAfter?: number
        filters?: ProductFilter[]
      } = {},
    ) =>
      new CatalogueError(code, `${message} (trace ${traceId})`, {
        ...details,
        traceId,
      })

    const send = async () => {
      onRequest?.()
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), LONGEST_ANSWER)
      try {
        const response = await fetch(url, {
          method,
          headers: {
            ...(body && { 'Content-Type': 'application/json' }),
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
            ...toHeaders(traceId),
          },
          body: body && JSON.stringify(body),
          cache: 'no-store',
          redirect: 'manual',
          signal: controller.signal,
        })
        return { response, text: await response.text() }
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
      const { response, text } = await send()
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

      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        // It isn't Centra's API that answers, or it is down.
      }
      return {
        ok,
        status,
        json,
        fail: (code, message, details) =>
          fail(code, message, { ...details, status }),
      }
    }
  }
}
