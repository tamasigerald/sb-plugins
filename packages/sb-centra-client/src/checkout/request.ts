import { type Answer, createSender, notCatalogue } from '../send.ts'

/** An answer of Centra. It can always have more fields than the ones that are read. */
export type Fields = Record<string, unknown>

/** A request that Centra refuses. */
type Refusal = Pick<Answer, 'status' | 'fail'> & {
  /**
   * Centra's reason for each field, such as "unknown". It can repeat the token,
   * so none of it goes into an error.
   */
  errors: Fields
  /** The body, without the language when Centra had refused it. */
  sent?: Fields
}

/** What to answer instead, or `undefined` when it is an error. */
type OnRefused = (refusal: Refusal) => Fields | Promise<Fields> | undefined

const toFields = (json: unknown): Fields | undefined =>
  typeof json === 'object' && json !== null ? (json as Fields) : undefined

/**
 * Sends requests to the Checkout API: a GET, or a POST when it has a body.
 * A language that the store doesn't have is left out, because Centra refuses the
 * whole request, and the Storefront API gives the names in the default one.
 */
export const createRequest = ({
  endpoint,
  token,
  onRequest,
}: {
  endpoint: string
  token: string
  onRequest?: () => void
}) => {
  const send = createSender({
    api: 'Checkout API',
    endpoint,
    token,
    onRequest,
    toHeaders: (traceId) => ({
      'X-Correlation-ID': traceId,
      // Without it, Centra creates a shopper's session for each request.
      'API-token': 'none',
    }),
  })

  const toUrl = (path: string) => {
    const url = new URL(endpoint)
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/${path}`
    return url.href
  }

  const request = async (
    path: string,
    body?: Fields,
    onRefused?: OnRefused,
  ): Promise<Fields> => {
    const answer = await send(toUrl(path), {
      method: body ? 'POST' : 'GET',
      body,
    })
    const { ok, status, fail } = answer
    const fields = toFields(answer.json)
    // An answer that isn't an error can have an empty list of them.
    const errors = toFields(fields?.errors) ?? {}
    const refused = Object.keys(errors)

    if (status === 403 && refused.includes('feature')) {
      throw fail(
        'refused',
        "Centra refused the request, because the store's API plugin doesn't have that feature on",
      )
    }
    if (status === 401 || status === 403) {
      throw fail('unauthorized', "Centra didn't accept the shared secret")
    }
    if (status < 500 && refused.length > 0) {
      if (body?.language && errors.language === 'not found') {
        return request(path, { ...body, language: undefined }, onRefused)
      }
      const instead = onRefused?.({ status, fail, errors, sent: body })
      if (instead) return instead
      // A 404 about something that wasn't sent is about the address.
      if (status !== 404 || refused.some((field) => body?.[field])) {
        throw fail('refused', 'Centra refused the request')
      }
    }
    if (!ok || !fields) throw notCatalogue(answer)
    return fields
  }
  return request
}
