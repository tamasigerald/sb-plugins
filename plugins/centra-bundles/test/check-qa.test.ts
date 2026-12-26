import type { Product, Section } from 'sb-centra-client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CheckError,
  checkApi,
  checkout,
  compareApis,
  findDifferences,
  readConnection,
  storefront,
  toLines,
} from '../scripts/check-qa'
import { orderSections } from '../store/order-sections'

// Only the IDs are looked at.
const section = (id: number, ...products: number[]): Section => ({
  id,
  quantity: 1,
  products: products.map((product) => ({ id: product }) as Product),
})

describe('the settings', () => {
  const TOKEN = 'invented-token'
  const read = (endpoint?: string, token?: string) =>
    readConnection({ API_ENDPOINT: endpoint, API_TOKEN: token }, 'API')

  it.each([
    'https://example.centraqa.com/api/checkout',
    'https://api-qa.example.com',
    'https://qa.example.com',
  ])('can be of QA, as %s', (endpoint) => {
    expect(read(endpoint, TOKEN)).toEqual({ endpoint, token: TOKEN })
  })

  it.each([
    ['production', 'https://example.centra.com/api/checkout', TOKEN],
    ['QA only in the path', 'https://example.centra.com/qa', TOKEN],
    ['QA only in the user', 'https://qa.@example.centra.com', TOKEN],
    ['production, of a store in "qa"', 'https://boutiqa.centra.com', TOKEN],
    ['a domain of Qatar', 'https://api.example.com.qa', TOKEN],
    ['a word that has "qa" in it', 'https://qatar.example.com', TOKEN],
    ['http', 'http://example.centraqa.com', TOKEN],
    ['what isn’t a URL', 'example.centraqa.com', TOKEN],
    ['no endpoint', undefined, TOKEN],
    ['no token', 'https://example.centraqa.com', undefined],
    ['an empty token', 'https://example.centraqa.com', ''],
  ])('are refused with %s, without repeating them', (_, endpoint, token) => {
    const refused = () => read(endpoint, token)
    expect(refused).toThrow(/^API_/)
    expect(refused).not.toThrow(/example\.|invented/)
  })
})

describe('the store and the plugin', () => {
  const bundle = { id: 501, sections: [section(12, 101, 102, 103)] }
  const bundles = [bundle, { id: 502, sections: [section(13, 301, 302)] }]
  const CENTRAS = [{ id: 12, items: [101, 102, 103].map((id) => ({ id })) }]
  const inStore = (saved: unknown) =>
    orderSections(saved, 501, CENTRAS).map(({ id, items }) => ({
      id,
      products: items.map((item) => item.id),
    }))

  it('have the same order', () => {
    expect(findDifferences(bundle, bundles, inStore)).toEqual([])
  })

  it('differ when the store ignores the order', () => {
    const differences = findDifferences(bundle, bundles, () =>
      inStore(undefined),
    )
    expect(differences).toContain('a reversed order')
    expect(differences).toContain('missing products')
  })

  it('differ when the store applies what the plugin doesn’t read', () => {
    const applies = (saved: unknown) => {
      const { bundles: all = [] } = Object(saved)
      return inStore({ format: 1, bundles: all.filter(Boolean) })
    }
    expect(findDifferences(bundle, bundles, applies)).toEqual([
      'a wrong bundle',
      'a newer format',
    ])
  })
})

it('the two APIs differ in a product, in a quantity or in a bundle', () => {
  const one = { id: 501, sections: [section(12, 101, 102)] }
  const compare = (other: typeof one) =>
    compareApis([one], [other]).map(({ id }) => id)
  expect(compare(structuredClone(one))).toEqual([])
  expect(compare({ id: 501, sections: [section(12, 102, 101)] })).toEqual([501])
  const twice = { ...section(12, 101, 102), quantity: 2 }
  expect(compare({ id: 501, sections: [twice] })).toEqual([501])
  expect(compareApis([one], []).map(({ id }) => id)).toEqual([501])
})

describe('a request of the README', () => {
  afterEach(() => vi.unstubAllGlobals())
  const connection = {
    endpoint: 'https://example.centraqa.com/api/checkout',
    token: 'invented-token',
  }
  const BUNDLES = [
    { id: 501, sections: [section(12, 101, 102)] },
    { id: 502, sections: [section(13, 301, 302)] },
  ]
  const answers = {
    'no answer': () => Promise.reject(new TypeError('invented-token')),
    'a redirect': async () =>
      new Response('invented-token', {
        status: 302,
        headers: { Location: 'https://other.example.com' },
      }),
    'a refused token': async () =>
      Response.json({ errors: { token: 'invented-token' } }, { status: 401 }),
    'an error of Centra': async () =>
      new Response('invented-token', { status: 500 }),
  }

  describe.each([storefront, checkout])('of %o', (createApi) => {
    it.each(Object.entries(answers))(
      'that gets %s is a problem without the token',
      async (_, answer) => {
        const fetch = vi.fn(answer)
        vi.stubGlobal('fetch', fetch)
        const problems = await checkApi(createApi(connection), BUNDLES)
        expect(problems.map(({ id }) => id)).toEqual([501, 502])
        const lines = toLines(problems, false)
        expect(lines).toHaveLength(1)
        expect(lines[0]).toMatch(
          /API: the request of the README failed \(\w+\)$/,
        )
        // The token only goes to Centra: a redirect isn't followed.
        expect(fetch).toHaveBeenCalledTimes(2)
        for (const [, init] of fetch.mock.calls as unknown[][]) {
          expect(init).toMatchObject({ redirect: 'manual' })
        }
      },
    )
  })

  it('that fails for one bundle doesn’t stop the others', async () => {
    const read = async (id: number) => {
      if (id === 501) throw new CheckError('the request has no bundle')
      return () => [{ id: 13, products: [301, 302] }]
    }
    const problems = await checkApi({ name: 'API', read }, BUNDLES)
    expect(problems[0]).toEqual({
      id: 501,
      problem: 'API: the request has no bundle',
    })
    expect(problems.slice(1).every(({ id }) => id === 502)).toBe(true)
    expect(problems.length).toBeGreaterThan(1)
  })
})

it('the output has the IDs only when they are asked for', () => {
  const problems = [
    { id: 501, problem: 'It differs' },
    { id: 502, problem: 'It differs' },
  ]
  expect(toLines(problems, false)).toEqual(['It differs'])
  expect(toLines(problems, true)).toEqual(['It differs: 501, 502'])
})
