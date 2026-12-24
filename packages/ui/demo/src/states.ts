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

const isOneOf = (options: object, value: unknown) =>
  typeof value === 'string' && Object.hasOwn(options, value)

/** The ones of the page before. Another plugin could have written them. */
export const readStates = (value: unknown): States | undefined => {
  const { field, list, bundle, qa } = Object(value)
  return isOneOf(FIELD_STATES, field) &&
    isOneOf(DATA_STATES, list) &&
    isOneOf(DATA_STATES, bundle) &&
    typeof qa === 'boolean'
    ? { field, list, bundle, qa }
    : undefined
}

export const FIELD_ERRORS: Record<FieldError, string> = {
  url: 'The proxy’s URL is missing or wrong. Ask your developer to check the option proxyUrl.',
  down: 'No proxy answers. Try again, or ask your developer to check proxyUrl.',
  denied:
    'The proxy refused access. Ask your developer to add this space to it.',
  token: 'There is no preview token. A space admin can create one in Settings.',
  qa: 'QA isn’t set up in the proxy. Ask your developer to add it.',
  unsupported:
    'This connection has no bundles. Ask your developer to use the Storefront API.',
}
