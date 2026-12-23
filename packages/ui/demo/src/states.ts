export const FIELD_STATES = {
  ready: 'With orders',
  empty: 'Empty',
  url: 'Wrong URL',
  down: 'No answer',
  denied: 'Access denied',
  token: 'No preview token',
  qa: 'QA not set up',
  unsupported: 'No bundles',
} as const

export const DATA_STATES = {
  ready: 'Ready',
  loading: 'Loading',
  empty: 'Empty',
  error: 'Error',
} as const

export type FieldState = keyof typeof FIELD_STATES
export type DataState = keyof typeof DATA_STATES
export type FieldError = Exclude<FieldState, 'ready' | 'empty'>

/** Which state the demo shows, because it has no server that can fail. */
export type States = {
  field: FieldState
  list: DataState
  bundle: DataState
  qa: boolean
}

export const FIELD_ERRORS: Record<FieldError, string> = {
  url: 'The proxy’s URL is missing or wrong. Ask your developer to check the option proxyUrl.',
  down: 'The proxy doesn’t answer. Try again in a minute, or tell your developer.',
  denied:
    'The proxy refused access. Ask your developer to add this space to it.',
  token:
    'This space has no preview token. An admin can create one in Settings.',
  qa: 'QA isn’t set up in the proxy. Ask your developer to add it.',
  unsupported:
    'This connection has no bundles. Ask your developer to use the Storefront API.',
}
