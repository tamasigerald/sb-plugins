export type CatalogueErrorCode =
  /** Centra didn't answer in time, or its address is wrong. */
  | 'unreachable'
  /** Centra doesn't accept the token. */
  | 'unauthorized'
  /** Centra asks to wait for longer than a request can. `retryAfter` says how long. */
  | 'busy'
  /** Centra understood the query and didn't run it, such as with a session token. */
  | 'refused'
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
  /** Finds the request in Centra's logs. Give it to Centra's support. */
  readonly traceId?: string

  constructor(
    code: CatalogueErrorCode,
    message: string,
    details: { status?: number; retryAfter?: number; traceId?: string } = {},
  ) {
    super(message)
    this.code = code
    this.status = details.status
    this.retryAfter = details.retryAfter
    this.traceId = details.traceId
  }
}
