import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { AskProxy } from '../src/proxy'
import { useBundleList } from '../src/use-bundle-list'

const storeOf =
  (...categories: { name: string[]; uri: string }[]): AskProxy =>
  async () => ({
    items: categories.map((category, index) => ({
      id: index + 1,
      name: category.uri,
      bundleType: 'flexible',
      category,
    })),
    total: categories.length,
    lastPage: 1,
  })
const TABLES = { name: ['Tables'], uri: 'tables' }
const CHAIRS = { name: ['Chairs'], uri: 'chairs' }
const UNNAMED = { name: [], uri: 'no-name' }

const open = (ask: AskProxy) =>
  renderHook(({ ask }) => useBundleList(ask, []), { initialProps: { ask } })

describe('the list of bundles', () => {
  it('has its categories by name, or by address when they have none', async () => {
    const { result } = open(storeOf(TABLES, UNNAMED, CHAIRS))
    await waitFor(() =>
      expect(result.current.categories).toEqual([
        'Chairs',
        'no-name',
        'Tables',
      ]),
    )
  })

  it('leaves a category that fresh data no longer has', async () => {
    let answer = storeOf(TABLES, CHAIRS)
    const { result } = open((path) => answer(path))
    await waitFor(() => expect(result.current.total).toBe(2))
    act(() => result.current.setCategory('Tables'))
    expect(result.current.total).toBe(1)
    answer = storeOf(CHAIRS, UNNAMED)
    act(() => result.current.refresh())
    await waitFor(() => expect(result.current.isRefreshing).toBe(false))
    expect(result.current.category).toBe('All categories')
    expect(result.current.total).toBe(2)
  })

  it.each(['answers', 'fails'])(
    'doesn’t use a proxy that %s after another took its place',
    async (how) => {
      const late = Promise.withResolvers<unknown>()
      const { result, rerender } = open(() => late.promise)
      rerender({ ask: storeOf(CHAIRS) })
      await waitFor(() => expect(result.current.total).toBe(1))
      await act(async () => {
        if (how === 'fails') late.reject(new Error())
        else late.resolve(await storeOf(TABLES, UNNAMED)(''))
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
      expect(result.current.total).toBe(1)
      expect(result.current.problem).toBeUndefined()
    },
  )
})
