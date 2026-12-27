import { ProxyError } from './error.ts'

/**
 * How many answers a space can ask Centra for in a minute, in each environment.
 * `centra-bundles` reads every product, 100 at a time, and reads them again for
 * fresh data. Three editors who open, search and refresh every plugin in the same
 * minute need about 540 in a store of 10,000 products.
 */
const MOST_REQUESTS = 1000

const MINUTE = 60_000

type Count = { requests: number; ends: number }

/**
 * Counts what is asked by each key, and throws when it is too much. The minute
 * starts with the first request. The counts are in memory, so each instance of
 * the proxy has its own.
 */
export const createLimit = () => {
  const counts = new Map<string, Count>()

  return (key: string) => {
    const now = Date.now()
    let count = counts.get(key)
    if (!count || count.ends <= now) {
      count = { requests: 0, ends: now + MINUTE }
      counts.set(key, count)
    }
    if (count.requests >= MOST_REQUESTS) {
      const retryAfter = Math.ceil((count.ends - now) / 1000)
      throw new ProxyError(
        429,
        'too_many_requests',
        `This space asked Centra too many times. Ask again in ${retryAfter} s`,
        { retryAfter },
      )
    }
    count.requests += 1
  }
}
