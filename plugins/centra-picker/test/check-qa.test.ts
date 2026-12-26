import { TYPES } from 'ui/lib/item-types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { answerCheckout } from '../../../packages/sb-centra-client/test/checkout-server'
import { answerStorefront } from '../../../packages/sb-centra-client/test/storefront-server'
import { toLines } from '../../../scripts/qa'
import {
  check,
  checkout,
  checkSelection,
  storefront,
} from '../scripts/check-qa'
import { pickedItems, type Type } from '../store/picked-items'

afterEach(() => vi.unstubAllGlobals())

const TOKEN = 'invented-token'
const ENV = {
  CENTRA_ENDPOINT: 'https://example.centraqa.com/graphql',
  CENTRA_TOKEN: TOKEN,
  CENTRA_CHECKOUT_ENDPOINT: 'https://example.centraqa.com/api/checkout',
  CENTRA_CHECKOUT_TOKEN: TOKEN,
}
const connection = { endpoint: ENV.CENTRA_CHECKOUT_ENDPOINT, token: TOKEN }

type Answer = (request: Request) => Promise<Response>

const serve = (answer: Answer) => {
  const asked: Request[] = []
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    asked.push(request.clone())
    return answer(request)
  })
  return asked
}

const serveCentra = () =>
  serve((request) =>
    request.url === ENV.CENTRA_ENDPOINT
      ? answerStorefront(request)
      : answerCheckout(request),
  )

it('the store shows what the plugin shows, in both APIs', async () => {
  serveCentra()
  expect(await check(ENV)).toEqual([])
})

it('fails when a type has fewer than two items, because nothing is ordered', async () => {
  serve(async (request) => {
    if (request.url === ENV.CENTRA_ENDPOINT) return answerStorefront(request)
    const answer = await answerCheckout(request)
    if (!request.url.endsWith('/brands')) return answer
    const { brands, ...rest } = await answer.json()
    return Response.json({ ...rest, brands: brands.slice(0, 1) })
  })
  await expect(check(ENV)).rejects.toThrow(
    'The Checkout API has no brands to order',
  )
})

describe('the settings', () => {
  it.each<[string, Partial<Record<keyof typeof ENV, string | undefined>>]>([
    ['production', { CENTRA_ENDPOINT: 'https://example.centra.com/graphql' }],
    [
      'production in the Checkout API',
      { CENTRA_CHECKOUT_ENDPOINT: 'https://example.centra.com/api/checkout' },
    ],
    ['http', { CENTRA_ENDPOINT: 'http://example.centraqa.com' }],
    ['no token', { CENTRA_CHECKOUT_TOKEN: undefined }],
  ])('are refused with %s, and nothing is read', async (_, wrong) => {
    const asked = serveCentra()
    await expect(check({ ...ENV, ...wrong })).rejects.toThrow(/^CENTRA_/)
    expect(asked).toEqual([])
  })
})

describe('a store that doesn’t do as the plugin', () => {
  const ANSWER = [103, 101, 102].map((id) => ({ id }))
  const problemsWith = async (read: (saved: unknown, type: Type) => number[]) =>
    checkSelection(
      { name: 'API', read: async (saved, type) => read(saved, type) },
      'brand',
      [101, 102, 103],
      new Set([101, 102, 103]),
    )
  const right = (saved: unknown, type: Type) =>
    pickedItems(saved, type, ANSWER).map(({ id }) => id)

  it('has no problem when it does as the plugin', async () => {
    expect(await problemsWith(right)).toEqual([])
  })

  it('has the order of Centra’s answer', async () => {
    const problems = await problemsWith((saved, type) => {
      const picked = right(saved, type)
      return ANSWER.map(({ id }) => id).filter((id) => picked.includes(id))
    })
    expect(toLines(problems, false)).toEqual([
      'API: the store and the plugin differ in the brands with a mixed order',
      'API: the store and the plugin differ in the brands with missing and repeated items',
    ])
  })

  it('applies what the plugin doesn’t read', async () => {
    const problems = await problemsWith((saved, type) =>
      right({ ...Object(saved), format: 1 }, type),
    )
    expect(toLines(problems, false)).toEqual([
      'API: the store and the plugin differ in the brands with a newer format',
    ])
  })

  it('loses an item, and only that one is named', async () => {
    const problems = await problemsWith((saved, type) =>
      right(saved, type).filter((id) => id !== 102),
    )
    expect(new Set(problems.map(({ id }) => id))).toEqual(new Set([102]))
  })

  it('repeats an item, and only that one is named', async () => {
    const problems = await problemsWith((saved, type) => {
      const picked = right(saved, type)
      return [...picked, ...picked.slice(-1)]
    })
    const repeated = problems.filter(({ problem }) =>
      problem.endsWith('with missing and repeated items'),
    )
    expect(repeated.map(({ id }) => id)).toEqual([101])
  })
})

describe.each([storefront, checkout])('a request of %o', (createApi) => {
  it.each<[string, Answer]>([
    ['no answer', () => Promise.reject(new TypeError(TOKEN))],
    [
      'a redirect',
      async () =>
        new Response(TOKEN, {
          status: 302,
          headers: { Location: 'https://other.example.com' },
        }),
    ],
    ['a refused token', async () => new Response(TOKEN, { status: 401 })],
    ['an error of Centra', async () => new Response(TOKEN, { status: 500 })],
  ])('that gets %s is a problem without the token', async (_, answer) => {
    const asked = serve(answer)
    for (const type of TYPES) {
      const problems = await checkSelection(
        createApi(connection),
        type,
        [101, 102],
        new Set([101, 102]),
      )
      const lines = toLines(problems, false)
      expect(lines).toHaveLength(1)
      expect(lines[0]).toMatch(/API: the request of the README failed \(\w+\)$/)
    }
    const hosts = new Set(asked.map(({ url }) => new URL(url).hostname))
    expect([...hosts]).toEqual(['example.centraqa.com'])
  })
})
