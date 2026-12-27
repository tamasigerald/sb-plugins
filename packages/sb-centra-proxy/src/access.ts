import { getRegionBaseUrl, type Region } from '@storyblok/region-helper'
import { createCache, createMemory } from './cache.ts'
import { ProxyError } from './error.ts'

/** The spaces whose editors may ask, by the region of Storyblok that has them. */
export type Spaces = ReadonlyMap<Region, ReadonlySet<number>>

/** How long Storyblok can take to answer, in milliseconds. */
const LONGEST_ANSWER = 10_000

/** How long a check that passed is remembered, in seconds. */
const REMEMBERED = 5 * 60

/** How long a token that Storyblok refused is remembered, in milliseconds. */
const REFUSED = 60_000

/** How many tokens are remembered of each kind, the right ones and the refused ones. */
const MOST_TOKENS = 1000

const denied = () =>
  new ProxyError(
    401,
    'access_denied',
    "The token isn't one of an editor of this store",
  )

const readToken = (request: Request) => {
  const header = request.headers.get('Authorization') ?? ''
  const token = /^Bearer +(.+)$/i.exec(header)?.[1]
  if (!token) {
    throw new ProxyError(
      401,
      'no_token',
      'The request has no token. Storyblok gives none to a plugin when the space has no preview token',
    )
  }
  return token
}

/**
 * The space whose editor has this token, `null` when it isn't one of these, and
 * `undefined` when Storyblok doesn't say. `fetch` writes the URL in its errors,
 * and the URL has the token, so they are never passed on.
 */
const askRegion = async (
  region: Region,
  spaces: ReadonlySet<number>,
  token: string,
): Promise<number | null | undefined> => {
  // Storyblok refuses the public token for a draft. Stores show it in their
  // pages, so it doesn't prove that someone is an editor.
  const url = new URL('/v2/cdn/spaces/me', getRegionBaseUrl(region))
  url.search = String(new URLSearchParams({ version: 'draft', token }))

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LONGEST_ANSWER)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) {
      const isRefused = response.status === 401 || response.status === 403
      return isRefused ? null : undefined
    }
    const { space } = (await response.json()) as { space: { id: number } }
    return spaces.has(space.id) ? space.id : null
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Gives the space whose editor asks. Throws unless the request has the token of an
 * editor of one of the spaces.
 */
export const createAccessCheck = (spaces: Spaces) => {
  const remember = createCache<number>(MOST_TOKENS)
  // Anyone can invent them, so they never take the place of a right one.
  const refused = createMemory<true>(MOST_TOKENS)

  const check = async (token: string): Promise<number> => {
    const answers = await Promise.all(
      [...spaces].map(([region, ids]) => askRegion(region, ids, token)),
    )
    const space = answers.find((answer) => typeof answer === 'number')
    if (space !== undefined) return space
    if (answers.includes(undefined)) {
      throw new ProxyError(
        503,
        'storyblok_unavailable',
        "Storyblok didn't answer, so the token couldn't be checked. Try again later",
      )
    }
    refused.set(token, true, Date.now() + REFUSED)
    throw denied()
  }

  return async (request: Request): Promise<number> => {
    const token = readToken(request)
    if (spaces.size === 0) {
      throw new ProxyError(
        500,
        'misconfigured',
        "The proxy isn't set up. Its address with /v1/health says what to correct",
      )
    }
    if (refused.get(token)) throw denied()
    return remember({
      key: token,
      seconds: REMEMBERED,
      read: () => check(token),
    })
  }
}
