import { createSender, notCatalogue } from '../send.ts'

/** An answer of Centra. It can always have more fields than the ones that are read. */
type Fields = Record<string, unknown>

const toFields = (json: unknown): Fields | undefined =>
  typeof json === 'object' && json !== null ? (json as Fields) : undefined

/**
 * Sends requests to the Checkout API: a GET, or a POST when it has a body.
 * `missing` is the answer when Centra itself says that it has nothing at that
 * path. Without it, that is an error, because the endpoint must be another one.
 */
export const createRequest = ({
  endpoint,
  token,
}: {
  endpoint: string
  token: string
}) => {
  const send = createSender({
    api: 'Checkout API',
    endpoint,
    token,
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

  return async (
    path: string,
    body?: object,
    missing?: Fields,
  ): Promise<Fields> => {
    const answer = await send(toUrl(path), {
      method: body ? 'POST' : 'GET',
      body,
    })
    const { ok, status, fail } = answer
    const fields = toFields(answer.json)
    // An answer that isn't an error can have an empty list of them.
    const errors = Object.keys(fields?.errors ?? {})

    if (status === 403 && errors.includes('feature')) {
      throw fail(
        'refused',
        "Centra refused the request, because the store's API plugin doesn't have that feature on",
      )
    }
    if (status === 401 || status === 403) {
      throw fail('unauthorized', "Centra didn't accept the shared secret")
    }
    if (status === 404 && errors.length > 0 && missing) return missing
    if (status < 500 && status !== 404 && errors.length > 0) {
      throw fail('refused', 'Centra refused the request')
    }
    if (!ok || !fields) throw notCatalogue(answer)
    return fields
  }
}
