import { vi } from 'vitest'

/** Answers every request of the test instead of the network, and keeps them. */
export const serve = (answer: (request: Request) => Promise<Response>) => {
  const requests: Request[] = []
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    requests.push(request.clone())
    return answer(request)
  })
  return requests
}
