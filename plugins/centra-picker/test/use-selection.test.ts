import { act, renderHook } from '@testing-library/react'
import { announce } from 'ui/lib/announce'
import type { ItemType } from 'ui/lib/item-types'
import { leave, leavePlace, leftByPrevious } from 'ui/lib/previous-page'
import { FIELD_NOTICE, toast } from 'ui/lib/toast'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSelection } from '../src/use-selection'
import { saveOf } from './open'

// The buttons of the notices are pressed here in any order, also the ones that
// an editor sees one at a time.
vi.mock('ui/lib/toast', () => ({
  FIELD_NOTICE: {},
  toast: Object.assign(vi.fn(), { dismiss: vi.fn() }),
}))
vi.mock('ui/lib/announce')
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
const openPage = (content: unknown, isInModal = false) => {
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
      useSelection({
        ...story,
        isInModal,
        setContent,
        withCopies: ({ items }) => items,
      }),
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
    add: (type: ItemType, id: number) =>
      act(() => result.current.add(type, id)),
    changeType: (type: ItemType) => act(() => result.current.changeType(type)),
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

describe('picking', () => {
  it('puts the item at the end, once', () => {
    const { add, saved } = openPage(brands(4))
    add('brand', 2)
    add('brand', 2)
    expect(saved).toEqual([brands(4, 2)])
  })

  it('gives the selection its first type', () => {
    const { add, saved } = openPage(undefined)
    add('category', 2)
    expect(saved).toEqual([saveOf('category', 2)])
  })

  it('takes away the undo of the same item, which could only do nothing', () => {
    const { add, remove, saved } = openPage(brands(1, 2))
    remove(1)
    add('brand', 1)
    expect(toast.dismiss).toHaveBeenCalledWith('brand/1')
    undo(0)
    expect(saved).toEqual([brands(2), brands(2, 1)])
  })

  it('leaves the undo of another item', () => {
    const { add, remove, ids } = openPage(brands(1, 2, 3))
    remove(1)
    remove(2)
    add('brand', 1)
    undo(1)
    expect(ids()).toEqual([3, 1, 2])
  })

  it('changes nothing in what can’t be read', () => {
    const { add, saved } = openPage({ format: 99 })
    add('brand', 1)
    expect(saved).toEqual([])
  })
})

describe('changing the type', () => {
  const products = (...ids: number[]) => saveOf('product', ...ids)

  it('empties the selection, says so, and can be undone', () => {
    const { changeType, saved } = openPage(products(1, 2))
    changeType('brand')
    expect(notices()[0]?.[0]).toBe(
      '2 products removed. A selection has one type.',
    )
    undo(0)
    expect(saved).toEqual([brands(), products(1, 2)])
  })

  it('saves nothing and says nothing when nothing is picked', () => {
    const { changeType, saved } = openPage(products())
    changeType('brand')
    expect(saved).toEqual([])
    expect(notices()).toEqual([])
  })

  it('needs another type, and one before', () => {
    const same = openPage(products(1))
    same.changeType('product')
    expect(same.saved).toEqual([])
    const first = openPage(undefined)
    first.changeType('product')
    expect(first.saved).toEqual([])
  })

  it('says when one item is back', () => {
    const { changeType } = openPage(products(1))
    changeType('brand')
    undo(0)
    expect(announce).toHaveBeenLastCalledWith('1 product is back')
  })

  it('also happens by picking an item of another one', () => {
    const { add, saved } = openPage(products(1, 2))
    add('brand', 5)
    undo(0)
    expect(saved).toEqual([brands(5), products(1, 2)])
  })

  it('leaves no undo of an item of the type before', () => {
    const { remove, changeType, saved } = openPage(products(1, 2))
    remove(1)
    changeType('brand')
    undo(0)
    expect(toast.dismiss).toHaveBeenCalledWith('product/1')
    expect(saved).toEqual([products(2), brands()])
  })

  it('leaves none of the type that its own undo takes away', () => {
    const { add, remove, changeType, saved } = openPage(products(1))
    changeType('brand')
    add('brand', 5)
    remove(5)
    undo(0)
    expect(toast.dismiss).toHaveBeenCalledWith('brand/5')
    undo(1)
    expect(saved.at(-1)).toEqual(products(1))
  })

  it('keeps what was picked meanwhile of the type that comes back', () => {
    const { add, changeType, saved } = openPage(products(1, 2))
    changeType('brand')
    add('product', 2)
    add('product', 9)
    undo(0)
    expect(saved.at(-1)).toEqual(products(1, 2, 9))
  })

  it('can be undone in the page that takes the place of this one', () => {
    const { changeType } = openPage(products(1, 2))
    changeType('brand')
    leavePlace('modal')
    const next = openPage(brands())
    undo(1)
    expect(next.saved).toEqual([products(1, 2)])
  })
})

describe('the notice', () => {
  it.each([
    ['the place of the field', false, FIELD_NOTICE],
    ['the usual place of the modal', true, undefined],
  ])('is in %s', (_, isInModal, classNames) => {
    openPage(brands(1), isInModal).remove(1)
    expect(notices()[0]?.[1]?.classNames).toBe(classNames)
  })

  it('says that the modal was here just now, however long ago it opened', () => {
    const isRemembered = () => leftByPrevious('undo') !== undefined
    sessionStorage.clear()
    openPage(brands(1), false).remove(1)
    expect(isRemembered()).toBe(false)
    openPage(brands(1), true).remove(1)
    expect(isRemembered()).toBe(true)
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
    type: 'brand',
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
      ['an item of no type', { type: 'campaign' }],
      [
        'a selection that can’t be read',
        { item: undefined, selection: { type: 'brand', items: [{ id: 0 }] } },
      ],
      [
        'a selection of no type',
        { item: undefined, selection: { items: [{ id: 1 }] } },
      ],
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
