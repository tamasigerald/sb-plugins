import type { Product } from 'sb-centra-client'
import { describe, expect, it } from 'vitest'
import { readBundles } from '../src/bundles'

/** A store with one bundle on each page, whose ID is the number of the page. */
const store = (lastPage: number) => {
  const asked: URLSearchParams[] = []
  const ask = async (path: string) => {
    const query = new URL(path, 'https://proxy.example.com').searchParams
    asked.push(query)
    if (query.has('ids')) return { items: [], missing: [] }
    const id = Number(query.get('page'))
    const items = [{ id, bundleType: 'flexible' } as Product]
    return { items, total: lastPage, lastPage }
  }
  return { ask, asked }
}

describe('reading the bundles', () => {
  it.each([1, 2, 5, 6])('asks for each of %i pages once', async (lastPage) => {
    const { ask, asked } = store(lastPage)
    const bundles = await readBundles(ask, { savedIds: [], isFresh: false })
    const pages = Array.from({ length: lastPage }, (_, index) => index + 1)
    expect(asked.map((query) => Number(query.get('page')))).toEqual(pages)
    expect(bundles.map(({ id }) => id)).toEqual(pages)
  })

  it('asks by ID only for the ones that no page has, 100 at a time', async () => {
    const { ask, asked } = store(1)
    const lost = Array.from({ length: 101 }, (_, index) => index + 1000)
    await readBundles(ask, { savedIds: [1, ...lost], isFresh: false })
    const ids = asked.flatMap((query) => query.get('ids') ?? [])
    expect(ids).toEqual([lost.slice(0, 100).join(), '1100'])
  })
})
