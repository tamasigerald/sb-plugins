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

  it.each([
    ['a third time when the total changes twice', [2, 2, 3], 3],
    ['no more than three times', [2, 2, 2], 3],
    ['once more when it changes once', [2, 3, 3], 2],
  ])('reads them %s', async (_, seconds, times) => {
    const reads: string[] = []
    const ask = async (path: string) => {
      const query = new URL(path, 'https://proxy.example.com').searchParams
      const page = Number(query.get('page'))
      if (page === 1) reads.push(query.get('fresh') ?? 'remembered')
      const read = reads.length
      const items = [{ id: read * 10 + page, bundleType: 'flexible' }]
      const total = page === 1 ? 3 : seconds[read - 1]
      return { items, total, lastPage: 2 }
    }
    const bundles = await readBundles(ask, { savedIds: [], isFresh: false })
    expect(reads).toEqual(['remembered', 'true', 'true'].slice(0, times))
    // Only what the last time had.
    expect(bundles.map(({ id }) => id)).toEqual([
      times * 10 + 1,
      times * 10 + 2,
    ])
  })

  it('asks by ID only for the ones that no page has, 100 at a time', async () => {
    const { ask, asked } = store(1)
    const lost = Array.from({ length: 101 }, (_, index) => index + 1000)
    await readBundles(ask, { savedIds: [1, ...lost], isFresh: false })
    const ids = asked.flatMap((query) => query.get('ids') ?? [])
    expect(ids).toEqual([lost.slice(0, 100).join(), '1100'])
  })

  it.each([
    [true, 'true'],
    [false, null],
  ])('asks by ID as for the pages, fresh or not: %s', async (isFresh, sent) => {
    const { ask, asked } = store(1)
    await readBundles(ask, { savedIds: [1000], isFresh })
    expect(asked.map((query) => query.get('fresh'))).toEqual([sent, sent])
  })
})
