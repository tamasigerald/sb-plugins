import { afterEach, describe, expect, it, vi } from 'vitest'
import { answerCheckout } from '../../../packages/sb-centra-client/test/checkout-server'
import { answerStorefront } from '../../../packages/sb-centra-client/test/storefront-server'
import { toLines } from '../../../scripts/qa'
import { check, checkLook, checkout, storefront } from '../scripts/check-qa'
import { type Look, readLook } from '../store/look'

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

it('fails with fewer than three products, because nothing is ordered', async () => {
  serve(async (request) => {
    if (request.url === ENV.CENTRA_ENDPOINT) return answerStorefront(request)
    const { products, ...rest } = await (await answerCheckout(request)).json()
    const productCount = 2
    return Response.json({
      ...rest,
      productCount,
      products: products?.slice(0, 2),
    })
  })
  await expect(check(ENV)).rejects.toThrow(
    'The Checkout API has no products to order',
  )
})

it('refuses production, and nothing is read', async () => {
  const asked = serveCentra()
  const wrong = { CENTRA_ENDPOINT: 'https://example.centra.com/graphql' }
  await expect(check({ ...ENV, ...wrong })).rejects.toThrow(/^CENTRA_/)
  expect(asked).toEqual([])
})

describe('a store that doesn’t do as the plugin', () => {
  type Product = { id: number }
  const ANSWER: Product[] = [103, 101, 102, 104].map((id) => ({ id }))
  const right = (saved: unknown) => readLook(saved, ANSWER)
  const problemsWith = (read: (saved: unknown) => Look<Product> | null) =>
    checkLook(
      { name: 'API', read: async (saved) => read(saved) },
      [101, 102, 103, 104],
      new Set([101, 102, 103, 104]),
    )
  const linesWith = async (change: (look: Look<Product>) => Look<Product>) => {
    const problems = await problemsWith((saved) => {
      const look = right(saved)
      return look && change(look)
    })
    return toLines(problems, false)
  }
  const differIn = (field: string) =>
    `API: the store and the plugin differ in a look with ${field}`

  it('has no problem when it does as the plugin', async () => {
    expect(await problemsWith(right)).toEqual([])
  })

  it('has the list in the order of Centra’s answer', async () => {
    const lines = await linesWith((look) => ({
      ...look,
      products: ANSWER.filter((one) => look.products.includes(one)),
    }))
    expect(lines).toContain(differIn('a mixed order'))
  })

  it('has a point in the order of the list', async () => {
    const lines = await linesWith((look) => ({
      ...look,
      points: look.points.map((point) => ({
        ...point,
        products: look.products.filter((one) => point.products.includes(one)),
      })),
    }))
    expect(lines).toContain(differIn('a mixed order'))
  })

  it('has the points in other places, or in another order', async () => {
    const moved = await linesWith((look) => ({
      ...look,
      points: look.points.map(({ x, y, products }) => ({
        x: y,
        y: x,
        products,
      })),
    }))
    expect(moved).toContain(differIn('a mixed order'))
    const turned = await linesWith((look) => ({
      ...look,
      points: look.points.toReversed(),
    }))
    expect(turned).toContain(differIn('a mixed order'))
  })

  it('shows the other view', async () => {
    const lines = await linesWith((look) => ({ ...look, view: 'points' }))
    expect(lines).toEqual([differIn('the view of the list')])
  })

  it('applies what the plugin doesn’t read', async () => {
    const problems = await problemsWith((saved) =>
      right(saved && { ...Object(saved), format: 1 }),
    )
    expect(toLines(problems, false)).toEqual([differIn('a newer format')])
  })

  it('loses a product, and only that one is named', async () => {
    const without = (products: Product[]) =>
      products.filter(({ id }) => id !== 102)
    const problems = await problemsWith((saved) => {
      const look = right(saved)
      return look && { ...look, products: without(look.products) }
    })
    expect(new Set(problems.map(({ id }) => id))).toEqual(new Set([102]))
  })

  it('loses a product everywhere, and it is named once for each look', async () => {
    const without = (products: Product[]) =>
      products.filter(({ id }) => id !== 102)
    const problems = await problemsWith((saved) => {
      const look = right(saved)
      if (!look) return null
      const points = look.points.map((point) => ({
        ...point,
        products: without(point.products),
      }))
      return { ...look, products: without(look.products), points }
    })
    const named = problems.filter(
      ({ id, problem }) => id === 102 && problem === differIn('a mixed order'),
    )
    expect(named).toHaveLength(1)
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
    const ids = [101, 102, 103]
    const problems = await checkLook(createApi(connection), ids, new Set(ids))
    const lines = toLines(problems, false)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/API: the request of the README failed \(\w+\)$/)
    const hosts = new Set(asked.map(({ url }) => new URL(url).hostname))
    expect([...hosts]).toEqual(['example.centraqa.com'])
  })
})
