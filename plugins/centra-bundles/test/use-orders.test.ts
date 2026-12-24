import { act, renderHook } from '@testing-library/react'
import type { Bundle } from 'sb-centra-client'
import { leavePlace, leftByPrevious } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { describe, expect, it, vi } from 'vitest'
import { useOrders } from '../src/use-orders'

const saved = (...ids: number[]) => ({
  format: 1,
  bundles: ids.map((id) => ({ id, sections: [] })),
})
/** With one section, which has these products. */
const order = (id: number, products: number[]) => ({
  id,
  sections: [{ id: 12, products }],
})

/** Storyblok answers each save only when the test says so. */
const open = (...ids: number[]) => openWith(saved(...ids))
const openWith = (content: object) => {
  const answers: (() => void)[] = []
  const setContent = () =>
    new Promise<void>((resolve) => answers.push(() => resolve()))
  const { result, rerender } = renderHook(
    ({ content }) => useOrders(content, setContent),
    { initialProps: { content } },
  )
  return {
    now: () => result.current.saved,
    remove: (id: number) => act(() => result.current.changes.removeOrder(id)),
    removeProduct: (id: number, product: number, section = 12) =>
      act(() => result.current.changes.removeProduct(id, section, product)),
    order: (id: number, products: number[]) =>
      act(() =>
        result.current.changes.orderSection(
          { id, sections: [{ id: 12, products: [] }] } as unknown as Bundle,
          12,
          products,
        ),
      ),
    answer: (index: number) => act(async () => answers[index]?.()),
    give: (...ids: number[]) => rerender({ content: saved(...ids) }),
  }
}

type Notice = { id: number | string; action?: { onClick: () => void } }
const notices = () => toast.getToasts() as Notice[]
const undo = (id: Notice['id']) =>
  act(() =>
    notices()
      .find((one) => one.id === id)
      ?.action?.onClick(),
  )

describe('the orders of the story', () => {
  it('stay as the editor left them until Storyblok has the newest', async () => {
    const story = open(501, 612, 613)
    story.remove(612)
    story.give(501, 612, 613)
    expect(story.now()).toEqual(saved(501, 613))

    story.remove(613)
    await story.answer(0)
    story.give(501, 613)
    expect(story.now()).toEqual(saved(501))

    await story.answer(1)
    story.give(502)
    expect(story.now()).toEqual(saved(502))
  })

  it('leave an undo to a page that starts before this one goes away', async () => {
    leavePlace('modal')
    const story = open(501, 612)
    // The modal was open for longer than any reload.
    const now = Date.now() + 60_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    story.remove(612)
    toast.dismiss()
    expect(toast.getToasts()).toEqual([])

    // Storyblok's "×": no "Done", and no `pagehide` yet.
    open(501)
    expect(toast.getToasts()).toMatchObject([{ id: 612 }])
  })

  it('leave no undo to the next page once the story has changed', async () => {
    leavePlace('modal')
    const story = open(501, 612)
    story.remove(612)
    await story.answer(0)
    expect(leftByPrevious('undo')).toMatchObject({
      removed: [{ before: [501] }],
    })
    story.give(502)
    expect(leftByPrevious('undo')).toMatchObject({ removed: [] })
  })
})

describe('the undo', () => {
  it('has a notice that says what was removed', () => {
    const story = openWith({ format: 1, bundles: [order(612, [999])] })
    story.removeProduct(612, 999)
    story.remove(612)
    expect(notices()).toMatchObject([
      { id: 612, title: 'The order of bundle 612 was removed' },
    ])
  })

  it('isn’t offered when there was nothing to remove', () => {
    const before = { format: 1, bundles: [order(501, [101])] }
    const story = openWith(before)
    story.removeProduct(501, 999)
    story.removeProduct(502, 101)
    story.remove(502)
    expect(story.now()).toEqual(before)
    expect(notices()).toEqual([])
  })

  // Each pair is removed and undone in every order.
  it.each([
    [
      [998, 999],
      [998, 999],
    ],
    [
      [998, 999],
      [999, 998],
    ],
    [
      [999, 998],
      [998, 999],
    ],
    [
      [999, 998],
      [999, 998],
    ],
  ] as const)(
    'puts the products %j in their places, undone as %j',
    (removed, undone) => {
      const all = [101, 998, 999, 102]
      const story = openWith({ format: 1, bundles: [order(501, all)] })
      for (const id of removed) story.removeProduct(501, id)
      undo(`501/12/${undone[0]}`)
      expect(story.now()).toEqual({
        format: 1,
        bundles: [order(501, [101, undone[0], 102])],
      })
      undo(`501/12/${undone[1]}`)
      expect(story.now()).toEqual({ format: 1, bundles: [order(501, all)] })
    },
  )

  it.each([
    [
      [501, 612],
      [501, 612],
    ],
    [
      [501, 612],
      [612, 501],
    ],
    [
      [612, 501],
      [501, 612],
    ],
    [
      [612, 501],
      [612, 501],
    ],
  ] as const)(
    'puts the orders %j in their places, undone as %j',
    (removed, undone) => {
      const story = open(501, 612, 613)
      for (const id of removed) story.remove(id)
      undo(undone[0])
      expect(story.now()).toEqual(saved(undone[0], 613))
      undo(undone[1])
      expect(story.now()).toEqual(saved(501, 612, 613))
    },
  )

  it('knows the place of a product only from its own section', () => {
    const story = openWith({
      format: 1,
      bundles: [
        {
          id: 501,
          sections: [
            { id: 12, products: [101, 998] },
            { id: 13, products: [101, 999] },
          ],
        },
        order(502, [101, 999]),
      ],
    })
    story.removeProduct(501, 998)
    story.removeProduct(501, 999, 13)
    story.removeProduct(502, 999)
    expect(leftByPrevious('undo')).toMatchObject({
      removed: [{ before: [101] }, { before: [101] }, { before: [101] }],
    })
  })

  it('puts a product after the others also when the story repeats one', () => {
    const story = openWith({
      format: 1,
      bundles: [order(501, [101, 102, 101, 999, 103])],
    })
    story.removeProduct(501, 999)
    undo('501/12/999')
    expect(story.now()).toEqual({
      format: 1,
      bundles: [order(501, [101, 102, 999, 103])],
    })
  })

  it('leaves a product once, when it came back meanwhile', () => {
    const story = openWith({ format: 1, bundles: [order(501, [102, 101])] })
    story.removeProduct(501, 102)
    story.order(501, [101, 102])
    undo('501/12/102')
    expect(story.now()).toEqual({
      format: 1,
      bundles: [order(501, [101, 102])],
    })
  })

  it('of a product goes away with the order of its bundle, and with no other', () => {
    const story = openWith({
      format: 1,
      bundles: [order(501, [101, 999]), order(502, [999])],
    })
    story.removeProduct(501, 999)
    story.removeProduct(502, 999)
    story.remove(502)
    const left = [{ product: 999, bundle: 501 }, { order: { id: 502 } }]
    expect(leftByPrevious('undo')).toMatchObject({ removed: left })
    undo('501/12/999')
    expect(story.now()).toEqual({
      format: 1,
      bundles: [order(501, [101, 999])],
    })
  })

  it('is only of the last time that the same was removed', () => {
    const story = openWith({ format: 1, bundles: [order(501, [101, 102])] })
    story.remove(501)
    story.order(501, [102, 101])
    story.remove(501)
    expect(leftByPrevious('undo')).toMatchObject({
      removed: [{ order: order(501, [102, 101]) }],
    })
  })
})
