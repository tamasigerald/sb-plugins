import { act, renderHook } from '@testing-library/react'
import { leavePlace, leftByPrevious } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { describe, expect, it, vi } from 'vitest'
import { useOrders } from '../src/use-orders'

const saved = (...ids: number[]) => ({
  format: 1,
  bundles: ids.map((id) => ({ id, sections: [] })),
})

/** Storyblok answers each save only when the test says so. */
const open = (...ids: number[]) => {
  const answers: (() => void)[] = []
  const setContent = () =>
    new Promise<void>((resolve) => answers.push(() => resolve()))
  const { result, rerender } = renderHook(
    ({ content }) => useOrders(content, setContent),
    { initialProps: { content: saved(...ids) } },
  )
  return {
    now: () => result.current.saved,
    remove: (id: number) => act(() => result.current.changes.removeOrder(id)),
    answer: (index: number) => act(async () => answers[index]?.()),
    give: (...ids: number[]) => rerender({ content: saved(...ids) }),
  }
}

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
    expect(leftByPrevious('undo')).toMatchObject({ removed: [{ index: 1 }] })
    story.give(502)
    expect(leftByPrevious('undo')).toMatchObject({ removed: [] })
  })
})
