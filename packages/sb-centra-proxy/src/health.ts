import {
  type Catalogue,
  CatalogueError,
  type CatalogueErrorCode,
} from 'sb-centra-client'
import { createCache } from './cache.ts'
import type { Connection, Environment, Problem, Settings } from './settings.ts'

/** The body of `/v1/health` and `/qa/v1/health`. Anyone can read it. */
export type Health = {
  ok: boolean
  /** Each variable that is missing or wrong. It never has the value. */
  problems: Problem[]
  /** What Centra's API can do. `null` when `CENTRA_API` doesn't say which one it is. */
  supports: Catalogue['supports'] | null
}

/** How long Centra's answer is remembered, in seconds, because anyone can ask for it. */
const REMEMBERED = 60

const NO_ACCESS =
  "Centra doesn't accept it. For the Storefront API, it must be the one in no-session mode"
const NO_ANSWER =
  "Centra's API doesn't answer there. Check it, or try again later if it is right"

/** What a failure of Centra says about the settings. The others say nothing. */
const CAUSES: Partial<
  Record<CatalogueErrorCode, { setting: 'endpoint' | 'token'; message: string }>
> = {
  unauthorized: { setting: 'token', message: NO_ACCESS },
  refused: { setting: 'token', message: NO_ACCESS },
  unreachable: { setting: 'endpoint', message: NO_ANSWER },
  unexpected: { setting: 'endpoint', message: NO_ANSWER },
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
    const cause = error instanceof CatalogueError && CAUSES[error.code]
    if (!cause) return []
    const { setting, message } = cause
    return [{ variable: variables[setting], problem: 'wrong', message }]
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
