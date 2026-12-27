import { describe, expect, it } from 'vitest'
import { readAll, readConnection, toLines } from './qa.ts'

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

it.each([
  ['one page', 1, [1, 2]],
  // An item can move to the next page between two requests.
  ['six pages', 6, [1, 2, 3, 4, 5, 6, 7]],
])('every item of %s is read once', async (_, lastPage, ids) => {
  const read = async ({ page, limit }: { page: number; limit: number }) => {
    expect(limit).toBe(100)
    const items = [{ id: page }, { id: page + 1 }]
    return { items, page, lastPage, total: 2 * lastPage }
  }
  const items = await readAll(read)
  expect(items.map(({ id }) => id)).toEqual(ids)
})

it('the output has the IDs only when they are asked for', () => {
  const problems = [
    { id: 501, problem: 'It differs' },
    { id: 502, problem: 'It differs' },
  ]
  expect(toLines(problems, false)).toEqual(['It differs'])
  expect(toLines(problems, true)).toEqual(['It differs: 501, 502'])
})
