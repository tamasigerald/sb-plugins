import { ProxyError } from './error.ts'

/** Centra's IDs are GraphQL numbers, which have 32 bits. */
export const MOST_INT = 2 ** 31 - 1

/** As many as Centra returns at once, so a request to the proxy is one to Centra. */
export const MOST_ITEMS = 100

const LONGEST_SEARCH = 200
const MOST_ATTRIBUTES = 20

type Parameter<Value> = {
  /** What it accepts, for whoever gets the error. */
  accepts: string
  /** `undefined` when the text isn't one of the values that it accepts. */
  read: (text: string) => Value | undefined
}

export type ParameterSet<Values> = {
  [name in keyof Values]: Parameter<Values[name]>
}

export const wholeNumber = (most = MOST_INT): Parameter<number> => ({
  accepts: `a whole number from 1 to ${most}`,
  read: (text) =>
    /^[1-9]\d{0,9}$/.test(text) && Number(text) <= most
      ? Number(text)
      : undefined,
})

const listOf = <Value>(
  most: number,
  items: string,
  { read }: Pick<Parameter<Value>, 'read'>,
): Parameter<Value[]> => ({
  accepts: `from 1 to ${most} ${items}, separated by commas`,
  read: (text) => {
    const values = text.split(',').map(read)
    return values.length <= most && values.every((value) => value !== undefined)
      ? values
      : undefined
  },
})

export const ids = listOf(MOST_ITEMS, 'IDs', wholeNumber())

export const attributes = listOf(MOST_ATTRIBUTES, 'names of attributes', {
  read: (text) => (/^[\w.-]{1,100}$/.test(text) ? text : undefined),
})

export const anyOf = <Value extends string>(
  ...values: Value[]
): Parameter<Value[]> =>
  listOf(values.length, `of ${values.join(', ')}`, {
    read: (text) => values.find((value) => value === text),
  })

export const search: Parameter<string> = {
  accepts: `a text of up to ${LONGEST_SEARCH} characters`,
  read: (text) => (text.length <= LONGEST_SEARCH ? text.trim() : undefined),
}

export const yes: Parameter<true> = {
  accepts: '"true"',
  read: (text) => text === 'true' || undefined,
}

export const readParameter = <Value>(
  name: string,
  parameter: Parameter<Value>,
  text?: string,
): Value => {
  const value = text === undefined ? undefined : parameter.read(text)
  if (value === undefined) {
    throw new ProxyError(
      400,
      'invalid_parameter',
      `"${name}" must be ${parameter.accepts}, and be only once`,
      { parameter: name },
    )
  }
  return value
}

/**
 * Reads a query that has only these parameters, each of them at most once. The
 * errors never repeat what was received, because it could be a token.
 */
export const readQuery = <Values extends object>(
  query: URLSearchParams,
  parameters: ParameterSet<Values>,
): Partial<Values> => {
  const names = Object.keys(parameters) as (keyof Values & string)[]
  if (
    [...query.keys()].some((name) => !names.some((known) => known === name))
  ) {
    throw new ProxyError(
      400,
      'unknown_parameter',
      names.length > 0
        ? `One of the parameters doesn't exist here. These do: ${names.join(', ')}`
        : 'This path has no parameters',
    )
  }
  const values: Partial<Values> = {}
  for (const name of names) {
    const [text, ...more] = query.getAll(name)
    if (text === undefined) continue
    values[name] = readParameter(
      name,
      parameters[name],
      more.length === 0 ? text : undefined,
    )
  }
  return values
}
