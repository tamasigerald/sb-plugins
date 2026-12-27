// The real proxy, from its source, with the invented Storyblok and Centra of its
// own tests. What the plugin says of an error is then what the proxy really gives.
import { onTestFinished, vi } from 'vitest'
import { reachLimit, start } from '../../../packages/sb-centra-proxy/test/world'

export const PROXY = 'https://proxy.example.com/centra'

export type Answer = (request: Request) => Promise<Response>

export const serve = (settings: Parameters<typeof start>[0] = {}) => {
  const { proxy, get } = start({ basePath: '/centra', ...settings })
  const services = globalThis.fetch
  const network = {
    /** What the plugin asked to its proxy. */
    asked: [] as Request[],
    /** What the plugin asked to anyone else. */
    others: [] as string[],
    /** Can be changed, as when the proxy stops or comes back. */
    answer: proxy as Answer,
    /** Other editors ask until the space has to wait. */
    reachLimit: () => reachLimit({ get }, '/centra'),
  }
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const { hostname } = new URL(input)
    if (/centra|storyblok/.test(hostname)) return services(input, init)
    if (!String(input).startsWith(PROXY)) {
      network.others.push(hostname)
      // As a browser does when the other site doesn't allow the header.
      if (new Headers(init?.headers).has('Authorization')) {
        throw new TypeError('Failed to fetch')
      }
      return new Response('', { status: 404 })
    }
    const request = new Request(input, init)
    network.asked.push(request.clone())
    return network.answer(request)
  })
  return network
}

/** The minute of the limit ends. */
export const passMinute = () => {
  vi.setSystemTime(Date.now() + 60_000)
  onTestFinished(() => {
    vi.useRealTimers()
  })
}

/** Until the plugin stops waiting. */
export const never: Answer = ({ signal }) =>
  new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason)),
  )
export const noAnswer: Answer = async () => {
  throw new TypeError('Failed to fetch')
}
