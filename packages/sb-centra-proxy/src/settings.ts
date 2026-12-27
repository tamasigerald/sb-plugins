import { getRegion, type Region } from '@storyblok/region-helper'
import type { Catalogue, StorefrontOptions } from 'sb-centra-client'
import type { Spaces } from './access.ts'

export type Variables = Readonly<Record<string, string | undefined>>

/** Creates the catalogue of one of Centra's APIs, and throws when a setting is wrong. */
export type Adapter = (options: StorefrontOptions) => Catalogue

/** By the value of `CENTRA_API`. */
export type Adapters = Readonly<Record<string, Adapter>>

export type Environment = 'production' | 'qa'

/** What has to be corrected or checked in a variable. It never has its value. */
export type Problem = {
  variable: string
  /** `unconfirmed` when Centra's answer, or the lack of one, doesn't tell whether it is right. */
  problem: 'missing' | 'wrong' | 'unconfirmed'
  message: string
}

/** Centra in one environment. */
export type Connection = {
  /** The value of `CENTRA_API`. Missing when no adapter has it. */
  api?: string
  /** Only when all its variables are right. `onRequest` is called before each request to Centra. */
  createCatalogue?: (onRequest?: () => void) => Catalogue
  /** What Centra's API can do. Missing when `CENTRA_API` is. */
  supports?: Catalogue['supports']
  problems: Problem[]
  /** The names of the variables that only this environment has. */
  variables: { endpoint: string; token: string }
  /** Whether both of them are missing. */
  isEmpty: boolean
  /** The names of the variables that can be left out and have a value. */
  optional: string[]
}

export type Settings = {
  /** `list` is empty when there is a problem, so nobody can ask. */
  spaces: { list: Spaces; problems: Problem[] }
} & Record<Environment, Connection>

/** An address and a token that every adapter accepts, to try the other settings. */
const RIGHT = { endpoint: 'https://centra.example.com', token: 'token' }

const LANGUAGE = /^[a-z]{2,3}([-_][a-z0-9]{2,8})*$/i

const MESSAGES = {
  endpoint:
    'It must be the URL of the Centra API, which starts with https:// and has no password',
  token: 'It must be the token of the Centra API, without spaces',
  spaces:
    'It must have the IDs of the Storyblok spaces whose editors may use the proxy, separated by commas',
  markets:
    'It must have IDs of markets, separated by commas. Leave it out for all of them',
  language:
    'It must be the code of a language, such as "sv". Leave it out for Centra\'s default',
}

const readIds = (text: string) =>
  text
    .split(',')
    .map((id) => (/^\s*\d+\s*$/.test(id) ? Number(id) : Number.NaN))

/** `undefined` when an ID is wrong, because the list isn't the one that someone meant. */
const readSpaces = (text: string): Spaces | undefined => {
  const spaces = new Map<Region, Set<number>>()
  for (const id of readIds(text)) {
    const region = getRegion(id)
    if (!region) return undefined
    spaces.set(region, (spaces.get(region) ?? new Set()).add(id))
  }
  return spaces
}

export const readSettings = (env: Variables, adapters: Adapters): Settings => {
  // A variable that is there without a value is one that nobody filled in.
  const get = (variable: string) => env[variable]?.trim() || undefined

  /** The problem of a variable that must be there. */
  const check = (
    variable: string,
    message: string,
    isRight: (value: string) => boolean,
  ): Problem[] => {
    const value = get(variable)
    if (value && isRight(value)) return []
    return [{ variable, problem: value ? 'wrong' : 'missing', message }]
  }

  /** The problem of a variable that can be left out. */
  const checkOptional = (...[variable, ...rest]: Parameters<typeof check>) =>
    get(variable) ? check(variable, ...rest) : []

  const api = get('CENTRA_API')
  const create = new Map(Object.entries(adapters)).get(api ?? '')

  /** Each adapter knows which settings its API can have. */
  const accepts = (options: Partial<StorefrontOptions>) => {
    try {
      create?.({ ...RIGHT, ...options })
      return true
    } catch {
      return false
    }
  }

  const known = Object.keys(adapters).map((name) => `"${name}"`)
  const sharedProblems = [
    ...check(
      'CENTRA_API',
      `It must be ${known.join(' or ')}, the Centra API that this version of the proxy can read`,
      () => create !== undefined,
    ),
    ...checkOptional('CENTRA_MARKETS', MESSAGES.markets, (text) => {
      const markets = readIds(text)
      return !markets.some(Number.isNaN) && accepts({ markets })
    }),
    ...checkOptional('CENTRA_LANGUAGE', MESSAGES.language, (text) =>
      LANGUAGE.test(text),
    ),
  ]

  const connect = (prefix: string): Connection => {
    const variables = {
      endpoint: `${prefix}CENTRA_ENDPOINT`,
      token: `${prefix}CENTRA_TOKEN`,
    }
    const problems = [
      ...sharedProblems,
      ...check(variables.endpoint, MESSAGES.endpoint, (endpoint) =>
        accepts({ endpoint }),
      ),
      ...check(variables.token, MESSAGES.token, (token) => accepts({ token })),
    ]
    const endpoint = get(variables.endpoint)
    const token = get(variables.token)
    const markets = get('CENTRA_MARKETS')

    return {
      api: create && api,
      createCatalogue:
        create && problems.length === 0 && endpoint && token
          ? (onRequest) =>
              create({
                endpoint,
                token,
                markets: markets === undefined ? undefined : readIds(markets),
                language: get('CENTRA_LANGUAGE'),
                onRequest,
              })
          : undefined,
      supports: create?.(RIGHT).supports,
      problems,
      variables,
      isEmpty: !endpoint && !token,
      optional: ['CENTRA_MARKETS', 'CENTRA_LANGUAGE'].filter(get),
    }
  }

  const spaces = readSpaces(get('STORYBLOK_SPACE_IDS') ?? '')

  return {
    spaces: {
      list: spaces ?? new Map(),
      problems: check(
        'STORYBLOK_SPACE_IDS',
        MESSAGES.spaces,
        () => spaces !== undefined,
      ),
    },
    production: connect(''),
    qa: connect('QA_'),
  }
}
