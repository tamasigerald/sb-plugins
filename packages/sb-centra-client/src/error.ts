import type { ProductFilter } from './catalogue.ts'

export type CatalogueErrorCode =
  /** Centra didn't answer in time, or its address is wrong. */
  | 'unreachable'
  /** Centra doesn't accept the token. */
  | 'unauthorized'
  /** Centra asks to wait for longer than a request can. `retryAfter` says how long. */
  | 'busy'
  /** Centra understood the query and didn't run it, such as with a session token. */
  | 'refused'
  /** Centra can't filter the store's products by something, as when its API plugin doesn't have that filter on. `filters` says which. */
  | 'unsupported'
  /** Centra failed, or what answers isn't its API. */
  | 'unexpected'

/**
 * Why Centra's catalogue couldn't be read. It never has text that comes from
 * Centra or from `fetch`, because either can repeat the token.
 */
export class CatalogueError extends Error {
  override readonly name = 'CatalogueError'
  readonly code: CatalogueErrorCode
  /** The HTTP status, when Centra answered. */
  readonly status?: number
  /** Seconds to wait before asking again. */
  readonly retryAfter?: number
  /** The filters that Centra can't apply. The products can be read without them. */
  readonly filters?: ProductFilter[]
  /** Finds the request in Centra's logs. Give it to Centra's support. */
  readonly traceId?: string

  constructor(
    code: CatalogueErrorCode,
    message: string,
    details: {
      status?: number
      retryAfter?: number
      filters?: ProductFilter[]
      traceId?: string
    } = {},
  ) {
    super(message)
    this.code = code
    this.status = details.status
    this.retryAfter = details.retryAfter
    this.filters = details.filters
    this.traceId = details.traceId
  }
}
