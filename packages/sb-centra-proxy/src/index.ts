import {
  createCheckoutCatalogue,
  createStorefrontCatalogue,
} from 'sb-centra-client'
import { createHandler } from './handler.ts'
import type { Variables } from './settings.ts'

export type { ErrorBody, ErrorCode, ErrorDetails } from './error.ts'
export type { Health } from './health.ts'
export type { Problem } from './settings.ts'

export type ProxyOptions = {
  /** Where the settings are. `process.env` without it. */
  env?: Variables
  /** The path that comes before `/v1`, such as "/api/centra". None without it. */
  basePath?: string
}

/**
 * The proxy: takes a `Request` and returns a `Response`. It never throws, also
 * when a setting is wrong: `/v1/health` says which one.
 */
export const createProxy = ({
  env = process.env,
  basePath = '',
}: ProxyOptions = {}) =>
  createHandler({
    env,
    basePath,
    adapters: {
      storefront: createStorefrontCatalogue,
      checkout: createCheckoutCatalogue,
    },
  })
