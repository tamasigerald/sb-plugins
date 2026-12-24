import { describe, expect, it } from 'vitest'
import { readEveryPage } from '#lib/pages'

const PAGE = { items: [{ id: 1 }], total: 1, lastPage: 1 }

describe('reading every page', () => {
  it.each([
    ['its items', { items: undefined }],
    ['the total', { total: undefined }],
    ['the last page', { lastPage: '1' }],
  ])('refuses an answer without %s', async (_, changes) => {
    const answer = readEveryPage(
      async () => ({ ...PAGE, ...changes }),
      'products',
      false,
    )
    await expect(answer).rejects.toMatchObject({ problem: 'url' })
  })

  it('says whether the items are fresh', async () => {
    const isFresh = async (wanted: boolean, totals: number[]) => {
      const ask = async (path: string) => ({
        ...PAGE,
        total: totals.shift(),
        lastPage: path.includes('page=1') && totals.length > 0 ? 2 : 1,
      })
      return (await readEveryPage(ask, 'products', wanted)).isFresh
    }
    expect(await isFresh(false, [1])).toBe(false)
    expect(await isFresh(true, [1])).toBe(true)
    // It changed between two pages, so it was read again.
    expect(await isFresh(false, [1, 2, 2, 2])).toBe(true)
  })
})
