import type { ProductFilter } from 'sb-centra-client'

export type ErrorCode =
  /** 400. The route doesn't have one of the parameters. */
  | 'unknown_parameter'
  /** 400. The value of `parameter` isn't one that it takes. */
  | 'invalid_parameter'
  /** 401. The token is empty. Storyblok sends none when the space has no preview token. */
  | 'no_token'
  /** 401. Storyblok doesn't know the token, or it is of another space. */
  | 'access_denied'
  /** 404. The proxy has no such path. */
  | 'unknown_route'
  /** 404. Centra doesn't return that bundle, or the product isn't a bundle. */
  | 'bundle_not_found'
  /** 405. Everything is read with GET. */
  | 'method_not_allowed'
  /** 429. The space asked Centra too many times. It can ask again in `retryAfter` seconds. */
  | 'too_many_requests'
  /**
   * 500. `variables` are missing or wrong. `/v1/health` says why. It has no
   * `variables` when the list of spaces is missing or wrong, because no token can be checked.
   */
  | 'misconfigured'
  /** 500. The proxy failed. */
  | 'unexpected'
  /** 501. The proxy has no settings for QA. */
  | 'qa_not_set_up'
  /** 501. Centra's API, or the store's plugin of that API, can't do it. */
  | 'unsupported'
  /** 502. Centra didn't answer. */
  | 'centra_unreachable'
  /** 502. Centra didn't accept the proxy's token. */
  | 'centra_unauthorized'
  /** 502. Centra understood the query and didn't run it. */
  | 'centra_refused'
  /** 502. Centra failed. */
  | 'centra_unexpected'
  /** 503. Centra asks to wait `retryAfter` seconds. */
  | 'centra_busy'
  /** 503. The token couldn't be checked. */
  | 'storyblok_unavailable'

export type ErrorDetails = {
  /** The parameter with a wrong value. */
  parameter?: string
  /** The names of the variables to correct. */
  variables?: string[]
  /** The product filters that Centra can't apply in this store. */
  filters?: ProductFilter[]
  /** What Centra's API can't return. */
  features?: string[]
  /** Seconds to wait before asking again. */
  retryAfter?: number
  /** Finds the request in Centra's logs. */
  traceId?: string
}

/** The body of every answer that isn't a 200. `/health` has its own. */
export type ErrorBody = {
  error: { code: ErrorCode; message: string } & ErrorDetails
}

/** An answer that isn't a 200. Its text never has anything that was received. */
export class ProxyError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly details: ErrorDetails

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details: ErrorDetails = {},
  ) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}
