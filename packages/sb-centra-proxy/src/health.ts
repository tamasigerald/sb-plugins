import { type Catalogue, CatalogueError } from 'sb-centra-client'
import { createCache } from './cache.ts'
import type { Connection, Environment, Problem, Settings } from './settings.ts'

/** The body of `/v1/health` and `/qa/v1/health`. Anyone can read it. */
export type Health = {
  ok: boolean
  /** Each variable that is missing, wrong or not confirmed. It never has the value. */
  problems: Problem[]
  /** What Centra's API can do. `null` when `CENTRA_API` doesn't say which one it is. */
  supports: Catalogue['supports'] | null
}

/** How long Centra's answer is remembered, in seconds, because anyone can ask for it. */
const REMEMBERED = 60

const NO_ACCESS =
  "Centra doesn't accept it. For the Storefront API, it must be the one in no-session mode"
const REFUSED = `${NO_ACCESS}. If it is, check CENTRA_MARKETS and CENTRA_LANGUAGE`
const NOT_CENTRA = "What answers there isn't Centra's API"
const NO_ANSWER =
  "Centra's catalogue can't be read there now. Check it, or try again later if it is right"

type Cause = { setting: 'endpoint' | 'token' } & Omit<Problem, 'variable'>

/** What a failure of Centra says about the settings, if anything. */
const findCause = ({ code, status }: CatalogueError): Cause | undefined => {
  switch (code) {
    case 'unauthorized':
      return { setting: 'token', problem: 'wrong', message: NO_ACCESS }
    case 'refused':
      return { setting: 'token', problem: 'wrong', message: REFUSED }
    case 'unreachable':
      return { setting: 'endpoint', problem: 'unconfirmed', message: NO_ANSWER }
    case 'unexpected':
      // Centra can be down at the right address. Only another answer proves
      // that it isn't there.
      return status !== undefined && status < 500
        ? { setting: 'endpoint', problem: 'wrong', message: NOT_CENTRA }
        : { setting: 'endpoint', problem: 'unconfirmed', message: NO_ANSWER }
    default:
      return undefined
  }
}

/** Reads something small, to know whether Centra accepts the settings. */
const tryCatalogue = async ({
  catalogue,
  variables,
}: Connection): Promise<Problem[]> => {
  try {
    await catalogue?.categories({ limit: 1 })
    return []
  } catch (error) {
    const cause = error instanceof CatalogueError && findCause(error)
    if (!cause) return []
    const { setting, problem, message } = cause
    return [{ variable: variables[setting], problem, message }]
  }
}

export const createHealthCheck = (settings: Settings) => {
  const remember = createCache<Problem[]>(2)

  return async (environment: Environment): Promise<Health> => {
    const connection = settings[environment]
    const problems = [
      ...settings.spaces.problems,
      ...connection.problems,
      ...(await remember({
        key: environment,
        seconds: REMEMBERED,
        read: () => tryCatalogue(connection),
      })),
    ]
    return {
      ok: problems.length === 0,
      problems,
      supports: connection.supports ?? null,
    }
  }
}
