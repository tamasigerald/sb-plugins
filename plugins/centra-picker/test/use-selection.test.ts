import { act, renderHook } from '@testing-library/react'
import { leave, leavePlace } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSelection } from '../src/use-selection'
import { saveOf } from './open'

// The buttons of the notices are pressed here in any order, also the ones that
// an editor sees one at a time.
vi.mock('ui/lib/toast', () => ({
  FIELD_NOTICE: {},
  toast: Object.assign(vi.fn(), { dismiss: vi.fn() }),
}))
const notices = () => vi.mocked(toast).mock.calls
const undo = (notice: number) => {
  const action = notices()[notice]?.[1]?.action as unknown as {
    onClick: () => void
  }
  act(() => action.onClick())
}

beforeEach(() => {
  vi.mocked(toast).mockClear()
})

const brands = (...ids: number[]) => saveOf('brand', ...ids)

/** A page of the plugin, whose saves are answered when the test says. */
const openPage = (content: unknown) => {
  const answers: PromiseWithResolvers<void>[] = []
  const saved: unknown[] = []
  const setContent = (next: unknown) => {
    saved.push(next)
    const answer = Promise.withResolvers<void>()
    answers.push(answer)
    return answer.promise
  }
  const { result, rerender } = renderHook(
    (story: { content: unknown; language: string }) =>
      useSelection({ ...story, setContent, withCopies: ({ items }) => items }),
    { initialProps: { content, language: 'default' } },
  )
  return {
    saved,
    answers,
    page: result,
    ids: () => {
      const now = result.current.saved
      return typeof now === 'object' ? now.items.map(({ id }) => id) : now
    },
    remove: (id: number) => act(() => result.current.remove(id, `Brand ${id}`)),
    /** What Storyblok gives to the plugin. */
    give: (next: unknown, language = 'default') =>
      rerender({ content: next, language }),
  }
}

describe('undoing', () => {
  it.each([1, 2, 3, 4])('puts item %i of 4 where it was', (id) => {
    const { remove, ids } = openPage(brands(1, 2, 3, 4))
    remove(id)
    undo(0)
    expect(ids()).toEqual([1, 2, 3, 4])
  })

  it.each([
    [0, 1],
    [1, 0],
  ])('puts two where they were, whichever is first: %i, %i', (...order) => {
    const { remove, ids } = openPage(brands(1, 2, 3, 4))
    remove(2)
    remove(3)
    for (const notice of order) undo(notice)
    expect(ids()).toEqual([1, 2, 3, 4])
  })

  it('puts one after what was before it, also in another order', () => {
    const { remove, page, ids } = openPage(brands(1, 2, 3, 4))
    remove(3)
    act(() => page.current.reorder([4, 2, 1]))
    undo(0)
    expect(ids()).toEqual([4, 2, 3, 1])
  })

  it('happens once', () => {
    const { remove, saved } = openPage(brands(1, 2))
    remove(2)
    undo(0)
    undo(0)
    expect(saved).toEqual([brands(1), brands(1, 2)])
  })

  it('is of the language where it was removed', async () => {
    const { remove, give, saved } = openPage(brands(1, 2))
    remove(2)
    // The other language can have the same.
    give(brands(1), 'de')
    undo(0)
    expect(saved).toEqual([brands(1)])
  })
})

describe('a change', () => {
  it('needs an item, and a type', () => {
    const { remove, saved } = openPage(brands(1))
    remove(2)
    expect(saved).toEqual([])
    expect(notices()).toEqual([])

    const empty = openPage(undefined)
    act(() => empty.page.current.reorder([]))
    expect(empty.saved).toEqual([])
  })
})

describe('what Storyblok gives', () => {
  it('is older than the last save until that is answered', async () => {
    const { remove, give, ids, answers } = openPage(brands(1, 2, 3))
    remove(1)
    remove(2)
    await act(async () => answers[0]?.resolve())
    give(brands(2, 3))
    expect(ids()).toEqual([3])
    await act(async () => answers[1]?.resolve())
    give(brands(8))
    expect(ids()).toEqual([8])
  })

  it('is shown after a save that failed', async () => {
    const { remove, give, ids, answers } = openPage(brands(1, 2))
    remove(1)
    await act(async () => answers[0]?.reject(new Error('Offline')))
    give(brands(8))
    expect(ids()).toEqual([8])
  })

  it('is shown at once when it is another language', () => {
    const { remove, give, ids } = openPage(brands(1, 2))
    remove(1)
    give(brands(8), 'de')
    expect(ids()).toEqual([8])
  })
})

describe('the page before', () => {
  const removed = (changes: object = {}) => ({
    item: { id: 2 },
    name: 'Brand 2',
    before: [1],
    until: Date.now() + 3000,
    ...changes,
  })
  const after = { type: 'brand', items: [{ id: 1 }, { id: 3 }] }
  const openAfter = (left: unknown, content: unknown = brands(1, 3)) => {
    leavePlace('modal')
    leave('undo', left)
    return openPage(content)
  }

  it('leaves its undo, for the time that it had left', () => {
    const { page, ids } = openAfter({ after, removed: [removed()] })
    expect(page.current.hasNotices).toBe(true)
    expect(notices()[0]?.[1]?.duration).toBeLessThanOrEqual(3000)
    undo(0)
    expect(ids()).toEqual([1, 2, 3])
  })

  it.each([
    ['nothing', () => null],
    ['no list', () => ({ after, removed: 'all' })],
    [
      'what was for another selection',
      () => ({ after: { ...after, items: [] }, removed: [removed()] }),
    ],
    ...[
      ['one whose time is over', { until: Date.now() - 1 }],
      ['one that never ends', { until: Number.MAX_VALUE }],
      ['one without a time', { until: undefined }],
      ['a name that isn’t a text', { name: { a: 1 } }],
      ['a place that isn’t a list', { before: 1 }],
      ['a place after something that isn’t an ID', { before: ['1'] }],
      ['an item that can’t exist', { item: { id: 0 } }],
    ].map(([name, changes]) => [
      name,
      () => ({ after, removed: [removed(changes as object)] }),
    ]),
  ] as [string, () => unknown][])('can’t leave %s', (_, left) => {
    const { page } = openAfter(left())
    expect(page.current.hasNotices).toBe(false)
    expect(notices()).toEqual([])
  })

  it('leaves no undo of a selection that was replaced since', async () => {
    const { remove, give, answers } = openPage(brands(1, 2, 3))
    remove(2)
    await act(async () => answers[0]?.resolve())
    give(brands(8))
    give(brands(1, 3))
    leavePlace('modal')
    expect(openPage(brands(1, 3)).page.current.hasNotices).toBe(false)
  })

  it('can’t bring an item twice', () => {
    const same = { type: 'brand', items: [{ id: 1 }, { id: 2 }] }
    const { ids, remove } = openAfter(
      { after: same, removed: [removed()] },
      brands(1, 2),
    )
    undo(0)
    expect(ids()).toEqual([1, 2])
    remove(2)
    undo(1)
    expect(ids()).toEqual([1, 2])
  })

  it('leaves one undo of each item', () => {
    const same = { type: 'brand', items: [{ id: 1 }, { id: 2 }] }
    const { saved, remove } = openAfter(
      { after: same, removed: [removed()] },
      brands(1, 2),
    )
    remove(2)
    undo(0)
    expect(saved).toEqual([brands(1)])
    undo(1)
    expect(saved).toEqual([brands(1), brands(1, 2)])
  })

  it('can’t change what can’t be read', () => {
    const { saved } = openAfter(
      { after: 'unreadable', removed: [removed()] },
      'women/shoes',
    )
    undo(0)
    expect(saved).toEqual([])
  })
})
