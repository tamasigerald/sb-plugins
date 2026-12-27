import { createSender, notCatalogue } from '../send.ts'
import type { TypedDocumentString } from './generated/graphql.ts'

const hasUserErrors = (part: unknown) =>
  (part as { userErrors?: unknown[] } | null)?.userErrors?.length

type GraphqlAnswer<Result> =
  { data?: Result | null; errors?: unknown[] } | null | undefined

/** Sends queries to the Storefront API. */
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
    api: 'Storefront API',
    endpoint,
    token,
    onRequest,
    // In the W3C Trace Context format.
    toHeaders: (traceId) => ({
      traceparent: `00-${traceId}-${traceId.slice(0, 16)}-01`,
    }),
  })

  return async <Result extends object, Variables>(
    document: TypedDocumentString<Result, Variables>,
    variables: Variables,
  ): Promise<Result> => {
    const answer = await send(endpoint, {
      method: 'POST',
      body: { query: document.toString(), variables },
    })
    const { ok, status, fail } = answer
    if (status === 401 || status === 403) {
      throw fail('unauthorized', "Centra didn't accept the token")
    }
    const { data, errors } = (answer.json as GraphqlAnswer<Result>) ?? {}
    if (!ok || !(data || errors?.length)) throw notCatalogue(answer)
    if (!data || errors?.length || Object.values(data).some(hasUserErrors)) {
      throw fail(
        'refused',
        'Centra refused the query. Check that the token is the one in no-session mode',
      )
    }
    return data
  }
}
