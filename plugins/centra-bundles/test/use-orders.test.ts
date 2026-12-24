import { act, renderHook } from '@testing-library/react'
import { leavePlace, leftByPrevious } from 'ui/lib/previous-page'
import { describe, expect, it } from 'vitest'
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
    remove: (id: number) => act(() => result.current.removeOrder(id)),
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
