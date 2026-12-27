import { ProxyError } from './error.ts'

/**
 * How many requests to Centra a space can cause in a minute, in each environment.
 * `centra-bundles` reads every product, 100 at a time, and reads them again for
 * fresh data. Three editors who open, search and refresh every plugin in the same
 * minute need about 540 in a store of 10,000 products.
 */
const MOST_REQUESTS = 1000

/**
 * The Checkout API needs more for the same answer. With several markets, each page
 * of products reads all of them. Three editors who never stop need about 3,700 when
 * Centra answers in 200 ms, because a read sends its requests one after the other.
 */
const MOST_CHECKOUT_REQUESTS = 4000

const MINUTE = 60_000

type Count = { requests: number; ends: number }

/**
 * Counts what is asked by each key, and throws when it is too much for the API.
 * The minute starts with the first request. The counts are in memory, so each
 * instance of the proxy has its own.
 */
export const createLimit = () => {
  const counts = new Map<string, Count>()

  return (key: string, api?: string) => {
    const now = Date.now()
    let count = counts.get(key)
    if (!count || count.ends <= now) {
      count = { requests: 0, ends: now + MINUTE }
      counts.set(key, count)
    }
    const most = api === 'checkout' ? MOST_CHECKOUT_REQUESTS : MOST_REQUESTS
    if (count.requests >= most) {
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
