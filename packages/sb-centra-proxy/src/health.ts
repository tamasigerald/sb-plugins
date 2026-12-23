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
const REFUSED =
  "Centra refuses the query, and doesn't say if it is because of this variable. Check it. For the Storefront API, the token must be the one in no-session mode"
const NOT_CENTRA = "What answers there isn't Centra's API"
const NO_ANSWER =
  "Centra's catalogue can't be read there now. Check it, or try again later if it is right"

/** What a failure to read Centra says about the settings. */
const findProblems = (
  error: unknown,
  { variables: { endpoint, token }, optional }: Connection,
): Problem[] => {
  const { code, status }: Partial<CatalogueError> =
    error instanceof CatalogueError ? error : {}
  if (code === 'refused' && optional.length > 0) {
    return [token, ...optional].map((variable) => ({
      variable,
      problem: 'unconfirmed',
      message: REFUSED,
    }))
  }
  if (code === 'unauthorized' || code === 'refused') {
    return [{ variable: token, problem: 'wrong', message: NO_ACCESS }]
  }
  // Centra can be down or busy at the right address. Only another answer proves
  // that it isn't there.
  if (code === 'unexpected' && status !== undefined && status < 500) {
    return [{ variable: endpoint, problem: 'wrong', message: NOT_CENTRA }]
  }
  return [{ variable: endpoint, problem: 'unconfirmed', message: NO_ANSWER }]
}

/** Reads something small, to know whether Centra accepts the settings. */
const tryCatalogue = async (connection: Connection): Promise<Problem[]> => {
  try {
    await connection.catalogue?.categories({ limit: 1 })
    return []
  } catch (error) {
    return findProblems(error, connection)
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
