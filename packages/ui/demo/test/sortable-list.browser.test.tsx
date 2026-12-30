import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, type Locator, page, userEvent } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import {
  type Outside,
  SortableHandle,
  SortableList,
  SortablePosition,
} from '#components/sortable-list'
import { GRID, useSortableItem } from '#lib/sortable'
import '../src/style.css'

const NAMES = ['Alder', 'Birch', 'Cedar', 'Daphne']
const reordered = vi.fn<(ids: number[]) => void>()

/** A plugin's own, such as a card that is dragged as a whole. */
function OwnHandle() {
  const { label, handleRef } = useSortableItem()
  return (
    <button
      ref={handleRef}
      type="button"
    >
      Card of {label}
    </button>
  )
}

type ListProps = {
  canRemove?: boolean
  hasOwnHandle?: boolean
  /** A notice about what was removed takes the focus. */
  hasNotice?: boolean
  layout?: 'rows' | 'grid'
  names?: string[]
  outside?: Outside
}

function List({
  canRemove,
  hasOwnHandle,
  hasNotice,
  layout,
  names = NAMES,
  outside,
}: ListProps) {
  const [items, setItems] = useState(names.map((name, id) => ({ id, name })))
  const list = (
    <SortableList
      layout={layout}
      className={layout === 'grid' ? GRID : undefined}
      outside={outside}
      items={items}
      labelOf={({ name }) => name}
      onReorder={(ids) => {
        reordered(ids)
        setItems(
          ids.flatMap((id) => items.find((item) => item.id === id) ?? []),
        )
      }}
    >
      {({ name }) => (
        <>
          {hasOwnHandle ? <OwnHandle /> : <SortableHandle />}
          <SortablePosition />
          <span>{name}</span>
          {canRemove && (
            <button
              type="button"
              onClick={() =>
                setItems(items.filter((item) => item.name !== name))
              }
            >
              Remove {name}
            </button>
          )}
        </>
      )}
    </SortableList>
  )
  return (
    <>
      {hasNotice && items.length < names.length && (
        <input
          // biome-ignore lint/a11y/noAutofocus: this is what is tested.
          autoFocus
          aria-label="Notice"
        />
      )}
      {list}
    </>
  )
}

const handle = (name: string) =>
  page.getByRole('button', { name: new RegExp(`^Move ${name}, `) })
const order = () =>
  [...document.querySelectorAll('li [aria-label^="Position of "]')].map(
    (field) => field.ariaLabel?.replace('Position of ', ''),
  )
const announcement = (text: string) =>
  expect.element(page.getByText(text, { exact: true }))

/** The real mouse and the real finger, which Chrome's own tools can move. */
type Point = { x: number; y: number }
const send = (method: string, params: object) =>
  cdp().send(method as 'Input.dispatchMouseEvent', params as never)
const middleOf = (target: string | Locator): Point => {
  const { x, y, width, height } = (
    typeof target === 'string' ? handle(target) : target
  )
    .element()
    .getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}
const mouse = {
  down: (at: Point) =>
    send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      button: 'left',
      buttons: 1,
      clickCount: 1,
      ...at,
    }),
  move: (at: Point) =>
    send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      button: 'left',
      buttons: 1,
      ...at,
    }),
  up: (at: Point) =>
    send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      button: 'left',
      clickCount: 1,
      ...at,
    }),
}
const finger = {
  down: (at: Point) =>
    send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }),
  move: (at: Point) =>
    send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] }),
  up: () =>
    send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  cancel: () =>
    send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }),
}
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const slide = async (
  tool: { move: (at: Point) => Promise<unknown> },
  from: Point,
  to: Point,
) => {
  for (let step = 1; step <= 10; step++) {
    await tool.move({
      x: from.x + ((to.x - from.x) * step) / 10,
      y: from.y + ((to.y - from.y) * step) / 10,
    })
    await frame()
  }
}
const prefer = (value: 'reduce' | '') =>
  send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value }],
  })
/** What slides now. */
const moving = () =>
  document
    .getAnimations()
    .flatMap((one) =>
      one.effect instanceof KeyframeEffect ? one.effect.getKeyframes() : [],
    )
    .filter((keyframe) => 'translate' in keyframe || 'transform' in keyframe)
/** The number of what is dragged says where it would land. */
const willLand = (name: string, position: number) =>
  expect
    .element(page.getByRole('textbox', { name: `Position of ${name}` }).first())
    .toHaveValue(String(position))

beforeEach(async () => {
  reordered.mockClear()
  await page.viewport(800, 600)
  await render(<List />)
  // One frame after the list, the drag library adds what a screen reader hears.
  await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
})
afterEach(async () => {
  await userEvent.keyboard('{Escape}')
})

describe('with the pointer', () => {
  it('drops an item where it is taken', async () => {
    const [from, to] = [middleOf('Alder'), middleOf('Cedar')]
    await mouse.down(from)
    await slide(mouse, from, to)
    await willLand('Alder', 3)
    expect(reordered).not.toHaveBeenCalled()
    await mouse.up(to)

    await vi.waitFor(() =>
      expect(order()).toEqual(['Birch', 'Cedar', 'Alder', 'Daphne']),
    )
    expect(reordered).toHaveBeenCalledExactlyOnceWith([1, 2, 0, 3])
  })

  it('puts everything back when Escape cancels the drag', async () => {
    const closeModal = vi.fn()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeModal()
    }
    document.addEventListener('keydown', onKey)
    const [from, to] = [middleOf('Alder'), middleOf('Cedar')]
    await mouse.down(from)
    await slide(mouse, from, to)
    await willLand('Alder', 3)
    await userEvent.keyboard('{Escape}')
    await mouse.up(to)

    await vi.waitFor(() => expect(order()).toEqual(NAMES))
    expect(reordered).not.toHaveBeenCalled()
    expect(closeModal).not.toHaveBeenCalled()
    document.removeEventListener('keydown', onKey)
  })

  it('changes nothing when an item is dropped where it was', async () => {
    const [from, to] = [middleOf('Alder'), middleOf('Cedar')]
    await mouse.down(from)
    await slide(mouse, from, to)
    await slide(mouse, to, from)
    await mouse.up(from)
    await wait(300)

    expect(order()).toEqual(NAMES)
    expect(reordered).not.toHaveBeenCalled()
  })
})

describe('in a list that is scrolled', () => {
  const SCROLLED = 30
  /**
   * As a bundle in a low window: a title that scrolls away, the name of the
   * section, which stays, and `scroll-padding`, so that a row is what the browser
   * keeps in place.
   */
  const open = async (layout: 'rows' | 'grid') => {
    await cleanup()
    await page.viewport(375, 340)
    await render(
      <div
        data-testid="scroller"
        style={{ height: 340, overflowY: 'auto', scrollPaddingTop: 48 }}
      >
        <div style={{ height: 56 }}>Bundle</div>
        <div style={{ position: 'sticky', top: 0, height: 48 }}>Section 1</div>
        <List
          layout={layout}
          names={[...NAMES, 'Elm', 'Fir', 'Gum', 'Hazel', 'Iroko', 'Juniper']}
        />
      </div>,
    )
    await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
    const scroller = page.getByTestId('scroller').element()
    scroller.scrollTop = SCROLLED
    // The browser chooses then which row it keeps in place.
    await frame()
    await frame()
    return scroller
  }

  it.each([
    ['rows', 'Birch', ['Birch', 'Alder', 'Cedar', 'Daphne']],
    // Two in each line, so it goes from the second line to the first.
    ['grid', 'Cedar', ['Cedar', 'Alder', 'Birch', 'Daphne']],
  ] as const)(
    'drops an item of %s over the first one, and scrolls nothing',
    async (layout, name, now) => {
      const scroller = await open(layout)
      const [from, to] = [middleOf(name), middleOf('Alder')]
      await mouse.down(from)
      await slide(mouse, from, to)
      // Long enough for it to go back, if the rows moved under the pointer.
      for (let count = 0; count < 20; count++) {
        await frame()
        expect(scroller.scrollTop).toBe(SCROLLED)
      }
      await wait(300)
      await mouse.up(to)

      await vi.waitFor(() => expect(order().slice(0, 4)).toEqual(now))
      expect(reordered).toHaveBeenCalledOnce()
      expect(scroller.scrollTop).toBe(SCROLLED)
    },
  )

  it('still scrolls while an item is at its edge', async () => {
    const scroller = await open('rows')
    const from = middleOf('Birch')
    const edge = { x: from.x, y: 332 }
    await mouse.down(from)
    await slide(mouse, from, edge)
    await vi.waitFor(() =>
      expect(scroller.scrollTop).toBe(
        scroller.scrollHeight - scroller.clientHeight,
      ),
    )
    await willLand('Birch', 10)
    await mouse.up(edge)
    await vi.waitFor(() => expect(order().at(-1)).toBe('Birch'))
  })
})

describe('dragged out of the list', () => {
  /** What the place on the right of the list was told. */
  const told = vi.fn<(...what: unknown[]) => void>()
  const EDGE = 400
  beforeEach(async () => {
    told.mockClear()
    await cleanup()
    await render(
      <div style={{ width: EDGE }}>
        <List
          canRemove
          outside={{
            onMove: (id, { x, isTouch }) => {
              told('move', id, isTouch)
              return x > EDGE
            },
            onDrop: (id, { x, y }) => told('drop', id, x, y),
            onLeave: () => told('leave'),
          }}
        />
      </div>,
    )
    await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
  })
  const rowOf = (name: string) =>
    [...document.querySelectorAll('li:not([data-dnd-placeholder])')].find(
      ({ textContent }) => textContent.startsWith(name),
    ) as HTMLElement
  const out = { x: EDGE + 100, y: 120 }

  it('is dropped there, and the list keeps its order', async () => {
    const [from, over] = [middleOf('Alder'), middleOf('Cedar')]
    await mouse.down(from)
    await slide(mouse, from, over)
    await willLand('Alder', 3)
    expect(told).toHaveBeenLastCalledWith('move', 0, false)
    await slide(mouse, over, out)
    // The others go back to their places, and the row isn't over what is there.
    await willLand('Alder', 1)
    await vi.waitFor(() =>
      expect(getComputedStyle(rowOf('Alder')).opacity).toBe('0'),
    )
    // It is still seen in the list, as the row that it was.
    const left = document.querySelector('[data-dnd-placeholder]') as HTMLElement
    const [style, usual] = [left, rowOf('Birch')].map((row) =>
      getComputedStyle(row),
    )
    expect(style?.visibility).toBe('visible')
    expect(style?.opacity).toBe('1')
    expect(style?.boxShadow).toBe(usual?.boxShadow)
    expect(style?.borderBottomColor).toBe(usual?.borderBottomColor)
    expect(told).not.toHaveBeenCalledWith('leave')
    await mouse.up(out)

    expect(told.mock.calls.slice(-2)).toEqual([
      ['drop', 0, out.x, out.y],
      ['leave'],
    ])
    await vi.waitFor(() => {
      expect(order()).toEqual(NAMES)
      expect(getComputedStyle(rowOf('Alder')).opacity).toBe('1')
    })
    expect(reordered).not.toHaveBeenCalled()
  })

  it('says nothing of the list when it is dropped there', async () => {
    const from = middleOf('Alder')
    await mouse.down(from)
    await slide(mouse, from, out)
    await mouse.up(out)
    await vi.waitFor(() => expect(told).toHaveBeenLastCalledWith('leave'))
    // Long enough for what the drag library says after a drop.
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(document.body.textContent).not.toContain('Dropped at')
  })

  it('doesn’t fly back to the list, as if it was refused', async () => {
    const from = middleOf('Alder')
    await mouse.down(from)
    await slide(mouse, from, out)
    await mouse.up(out)
    await vi.waitFor(() => expect(told).toHaveBeenLastCalledWith('leave'))
    // The list is drawn again a moment later, and nothing goes back to it until then.
    while (document.querySelector('[data-dnd-placeholder]')) {
      expect(document.querySelector('[data-dnd-dropping]')).toBeNull()
      await frame()
    }
  })

  it('keeps the order when it leaves so fast that the rows are still moved', async () => {
    const [from, over] = [middleOf('Alder'), middleOf('Cedar')]
    await mouse.down(from)
    await slide(mouse, from, over)
    await willLand('Alder', 3)
    await mouse.move(out)
    await mouse.up(out)
    await vi.waitFor(() => expect(told).toHaveBeenLastCalledWith('leave'))
    await vi.waitFor(() => expect(order()).toEqual(NAMES))
    expect(reordered).not.toHaveBeenCalled()
  })

  it('moves no row while it is just outside, over the list still', async () => {
    const from = middleOf('Alder')
    await mouse.down(from)
    const [near, lower] = [
      { x: EDGE + 5, y: from.y },
      { x: EDGE + 5, y: middleOf('Daphne').y },
    ]
    await slide(mouse, from, near)
    await slide(mouse, near, lower)
    await new Promise((resolve) => setTimeout(resolve, 300))
    await willLand('Alder', 1)
    await mouse.up(lower)
    await vi.waitFor(() => expect(told).toHaveBeenLastCalledWith('leave'))
    await vi.waitFor(() => expect(order()).toEqual(NAMES))
    expect(reordered).not.toHaveBeenCalled()
  })

  it('follows the pointer to the side before it is out', async () => {
    const from = middleOf('Alder')
    const to = { x: from.x + 120, y: from.y + 10 }
    const { left } = rowOf('Alder').getBoundingClientRect()
    await mouse.down(from)
    await slide(mouse, from, to)
    await vi.waitFor(() =>
      expect(rowOf('Alder').getBoundingClientRect().left).toBeCloseTo(
        left + 120,
        0,
      ),
    )
    await mouse.up(to)
  })

  it('goes on in the list when it comes back', async () => {
    const [from, over] = [middleOf('Alder'), middleOf('Birch')]
    await mouse.down(from)
    await slide(mouse, from, out)
    await slide(mouse, out, over)
    await willLand('Alder', 2)
    await mouse.up(over)

    expect(told).toHaveBeenCalledWith('leave')
    expect(told).not.toHaveBeenCalledWith('drop', 0, over.x, over.y)
    await vi.waitFor(() =>
      expect(order()).toEqual(['Birch', 'Alder', 'Cedar', 'Daphne']),
    )
    expect(reordered).toHaveBeenCalledExactlyOnceWith([1, 0, 2, 3])
  })

  it('changes nothing when Escape cancels the drag', async () => {
    const from = middleOf('Cedar')
    await mouse.down(from)
    await slide(mouse, from, out)
    await userEvent.keyboard('{Escape}')
    await mouse.up(out)

    await vi.waitFor(() => expect(order()).toEqual(NAMES))
    await announcement(
      'Cancelled. It is back in its place.',
    ).toBeInTheDocument()
    expect(told).toHaveBeenLastCalledWith('leave')
    expect(told.mock.calls.flat()).not.toContain('drop')
    expect(reordered).not.toHaveBeenCalled()
  })

  it('can be with a finger', async () => {
    const from = middleOf('Daphne')
    await finger.down(from)
    await slide(finger, from, out)
    await vi.waitFor(() =>
      expect(getComputedStyle(rowOf('Daphne')).opacity).toBe('0'),
    )
    await finger.up()

    expect(told).toHaveBeenCalledWith('move', 3, true)
    expect(told).toHaveBeenCalledWith('drop', 3, out.x, out.y)
    await vi.waitFor(() => expect(order()).toEqual(NAMES))
  })

  it('still orders the list with the keyboard', async () => {
    ;(handle('Alder').element() as HTMLElement).focus()
    await userEvent.keyboard(' ')
    await announcement('Alder picked up, position 1 of 4.').toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    await announcement('Now position 2 of 4.').toBeInTheDocument()
    await userEvent.keyboard(' ')
    await vi.waitFor(() =>
      expect(order()).toEqual(['Birch', 'Alder', 'Cedar', 'Daphne']),
    )
    expect(told).not.toHaveBeenCalled()
  })
})

describe('sideways', () => {
  it.each([
    ['rows', false],
    ['grid', true],
  ] as const)('an item of %s moves: %s', async (layout, moves) => {
    await cleanup()
    await render(<List layout={layout} />)
    await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
    const from = middleOf('Alder')
    const to = { x: from.x + 100, y: from.y + 20 }
    await mouse.down(from)
    await slide(mouse, from, to)
    await vi.waitFor(() =>
      expect(Math.round(middleOf('Alder').x - from.x)).toBe(moves ? 100 : 0),
    )
    await userEvent.keyboard('{Escape}')
    await mouse.up(to)
  })
})

describe('with reduced motion', () => {
  afterEach(() => prefer(''))

  it.each([
    ['slides the other rows without it', '', true],
    ['moves them at once with it', 'reduce', false],
  ] as const)('%s', async (_, value, moves) => {
    await prefer(value)
    await cleanup()
    await render(<List />)
    await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
    const [from, to] = [middleOf('Alder'), middleOf('Cedar')]
    let seen = 0
    await mouse.down(from)
    await slide(
      {
        move: async (at) => {
          await mouse.move(at)
          seen += moving().length
        },
      },
      from,
      to,
    )
    await willLand('Alder', 3)
    await mouse.up(to)
    await frame()
    seen += moving().length

    expect(seen > 0).toBe(moves)
    await vi.waitFor(() =>
      expect(order()).toEqual(['Birch', 'Cedar', 'Alder', 'Daphne']),
    )
  })
})

it('keeps the focus on the handle after a drop with reduced motion', async () => {
  await prefer('reduce')
  await cleanup()
  await render(<List />)
  await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
  ;(handle('Alder').element() as HTMLElement).focus()
  await userEvent.keyboard(' ')
  await announcement('Alder picked up, position 1 of 4.').toBeInTheDocument()
  await userEvent.keyboard('{ArrowDown}')
  await announcement('Now position 2 of 4.').toBeInTheDocument()
  await userEvent.keyboard(' ')
  await vi.waitFor(() =>
    expect(order()).toEqual(['Birch', 'Alder', 'Cedar', 'Daphne']),
  )
  await expect.element(handle('Alder')).toHaveFocus()
  await prefer('')
})

describe('with a finger', () => {
  it('drops an item where it is taken', async () => {
    const [from, to] = [middleOf('Daphne'), middleOf('Birch')]
    await finger.down(from)
    await wait(300)
    await slide(finger, from, to)
    await willLand('Daphne', 2)
    await finger.up()

    await vi.waitFor(() =>
      expect(order()).toEqual(['Alder', 'Daphne', 'Birch', 'Cedar']),
    )
    expect(reordered).toHaveBeenCalledExactlyOnceWith([0, 3, 1, 2])
  })

  it('drags by the handle as soon as it moves', async () => {
    const [from, to] = [middleOf('Daphne'), middleOf('Birch')]
    await finger.down(from)
    await slide(finger, from, to)
    await willLand('Daphne', 2)
    await finger.up()

    await vi.waitFor(() =>
      expect(order()).toEqual(['Alder', 'Daphne', 'Birch', 'Cedar']),
    )
  })

  it('drags nothing when it only taps the handle', async () => {
    await finger.down(middleOf('Daphne'))
    await finger.up()
    await wait(300)

    expect(order()).toEqual(NAMES)
    expect(reordered).not.toHaveBeenCalled()
  })

  it('has to hold a card first, since moving over it scrolls', async () => {
    await cleanup()
    await render(<List hasOwnHandle />)
    const card = (name: string) =>
      page.getByRole('button', { name: `Card of ${name}` })
    await expect.element(card('Daphne')).toHaveAttribute('aria-describedby')
    const [from, to] = [middleOf(card('Daphne')), middleOf(card('Birch'))]
    await finger.down(from)
    await slide(finger, from, to)
    await finger.up()
    await wait(300)
    expect(order()).toEqual(NAMES)

    await finger.down(from)
    await wait(300)
    await slide(finger, from, to)
    await willLand('Daphne', 2)
    await finger.up()
    await vi.waitFor(() =>
      expect(order()).toEqual(['Alder', 'Daphne', 'Birch', 'Cedar']),
    )
  })

  it('puts everything back when the system takes the touch away', async () => {
    const [from, to] = [middleOf('Daphne'), middleOf('Birch')]
    await finger.down(from)
    await wait(300)
    await slide(finger, from, to)
    await willLand('Daphne', 2)
    await finger.cancel()

    await vi.waitFor(() => expect(order()).toEqual(NAMES))
    expect(reordered).not.toHaveBeenCalled()
  })
})

describe('with the keyboard', () => {
  const pickUp = async (name: string) => {
    ;(handle(name).element() as HTMLElement).focus()
    await userEvent.keyboard(' ')
    await announcement(
      `${name} picked up, position ${NAMES.indexOf(name) + 1} of 4.`,
    ).toBeInTheDocument()
  }

  it('moves with the arrows, drops with space, and says where', async () => {
    await pickUp('Alder')
    await userEvent.keyboard('{ArrowDown}')
    await announcement('Now position 2 of 4.').toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    await announcement('Now position 3 of 4.').toBeInTheDocument()
    await userEvent.keyboard(' ')

    await vi.waitFor(() =>
      expect(order()).toEqual(['Birch', 'Cedar', 'Alder', 'Daphne']),
    )
    expect(reordered).toHaveBeenCalledExactlyOnceWith([1, 2, 0, 3])
    await expect.element(handle('Alder')).toHaveFocus()
    await expect
      .element(handle('Alder'))
      .toHaveAccessibleName('Move Alder, position 3 of 4')
  })

  it('puts everything back when Escape cancels the drag', async () => {
    await pickUp('Alder')
    await userEvent.keyboard('{ArrowDown}')
    await announcement('Now position 2 of 4.').toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    await announcement(
      'Cancelled. It is back in its place.',
    ).toBeInTheDocument()
    await vi.waitFor(() => expect(order()).toEqual(NAMES))
    expect(reordered).not.toHaveBeenCalled()
  })
})

describe('when the items change after the first render', () => {
  type Item = { id: number; name: string }
  const before = NAMES.map((name, id) => ({ id, name }))
  const nameOf = ({ name }: Item) => name
  const listOf = (items: Item[], labelOf = nameOf) => (
    <SortableList
      items={items}
      labelOf={labelOf}
      onReorder={reordered}
    >
      {() => (
        <>
          <SortableHandle />
          <SortablePosition />
        </>
      )}
    </SortableList>
  )
  const change = async (...now: Parameters<typeof listOf>) => {
    await cleanup()
    const { rerender } = await render(listOf(before))
    await expect.element(handle('Alder')).toHaveAttribute('aria-describedby')
    await rerender(listOf(...now))
  }
  const edited = before.map((item) =>
    item.id === 0 ? { id: 0, name: 'Alder wood' } : item,
  )
  const added = [{ id: 4, name: 'Elm' }, ...before]

  it.each([
    ['an edited name', 'Alder wood', 4, [1, 0, 2, 3], edited, nameOf],
    ['an added item', 'Elm', 5, [0, 4, 1, 2, 3], added, nameOf],
    ['one less item', 'Birch', 3, [2, 1, 3], before.slice(1), nameOf],
    [
      'other labels',
      'Oak Alder',
      4,
      [1, 0, 2, 3],
      before,
      ({ name }: Item) => `Oak ${name}`,
    ],
  ])(
    'says and orders what is there now, with %s',
    async (_, name, total, ids, items, labelOf) => {
      await change(items, labelOf)
      const element = handle(name)
      await expect.element(element).toHaveAttribute('aria-describedby')
      ;(element.element() as HTMLElement).focus()
      await userEvent.keyboard(' ')
      await announcement(
        `${name} picked up, position 1 of ${total}.`,
      ).toBeInTheDocument()
      await userEvent.keyboard('{ArrowDown}')
      await announcement(`Now position 2 of ${total}.`).toBeInTheDocument()
      await userEvent.keyboard(' ')
      await announcement(
        `Dropped at position 2 of ${total}.`,
      ).toBeInTheDocument()
      await vi.waitFor(() =>
        expect(reordered).toHaveBeenCalledExactlyOnceWith(ids),
      )
    },
  )

  it('moves an added item to the number that is typed', async () => {
    await change(added)
    await page.getByRole('textbox', { name: 'Position of Elm' }).fill('5')
    await userEvent.keyboard('{Enter}')
    expect(reordered).toHaveBeenCalledExactlyOnceWith([0, 1, 2, 3, 4])
    await announcement('Elm moved to position 5 of 5').toBeInTheDocument()
  })
})

describe('when an item removes itself', () => {
  const remove = async (name: string) => {
    const button = page.getByRole('button', { name: `Remove ${name}` })
    ;(button.element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
  }

  it('gives the focus to the item that takes its place', async () => {
    await cleanup()
    await render(<List canRemove />)
    await remove('Birch')
    await expect.element(handle('Cedar')).toHaveFocus()
    await remove('Daphne')
    await expect.element(handle('Cedar')).toHaveFocus()
    await remove('Alder')
    await remove('Cedar')
    expect(document.activeElement).toBe(document.body)
  })

  /** As something else does, without the focus. */
  const removeFromAfar = (name: string) =>
    (
      page
        .getByRole('button', { name: `Remove ${name}` })
        .element() as HTMLElement
    ).click()

  it.each([
    ['before', 'Alder'],
    ['after', 'Daphne'],
  ])('still does after an item %s it was removed', async (_, other) => {
    await cleanup()
    await render(<List canRemove />)
    const button = page.getByRole('button', { name: 'Remove Birch' })
    ;(button.element() as HTMLElement).focus()
    removeFromAfar(other)
    await expect.element(handle(other)).not.toBeInTheDocument()
    await expect.element(button).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.element(handle('Cedar')).toHaveFocus()
  })

  it('takes no focus that wasn’t in the item', async () => {
    await cleanup()
    await render(<List canRemove />)
    const button = page.getByRole('button', { name: 'Remove Birch' })
    ;(button.element() as HTMLElement).focus()
    ;(button.element() as HTMLElement).blur()
    removeFromAfar('Birch')
    await expect.element(handle('Birch')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves the focus to a notice that takes it', async () => {
    await cleanup()
    await render(
      <List
        canRemove
        hasNotice
      />,
    )
    await remove('Birch')
    await expect
      .element(page.getByRole('textbox', { name: 'Notice' }))
      .toHaveFocus()
  })

  it('gives it to the handle that a plugin made, too', async () => {
    await cleanup()
    await render(
      <List
        canRemove
        hasOwnHandle
      />,
    )
    await remove('Birch')
    await expect
      .element(page.getByRole('button', { name: 'Card of Cedar' }))
      .toHaveFocus()
  })
})

describe('with a number', () => {
  const type = async (name: string, text: string) => {
    const field = page.getByRole('textbox', {
      name: `Position of ${name}`,
      exact: true,
    })
    await field.fill(text)
    await userEvent.keyboard('{Enter}')
    return field
  }

  it('moves the item there, and the focus goes with it', async () => {
    const field = await type('Alder', '3')
    expect(order()).toEqual(['Birch', 'Cedar', 'Alder', 'Daphne'])
    await announcement('Alder moved to position 3 of 4').toBeInTheDocument()
    await expect.element(field).toHaveFocus()
  })

  it('moves the item when the editor goes to another field, which keeps the focus', async () => {
    const other = page.getByRole('textbox', { name: 'Position of Daphne' })
    await page.getByRole('textbox', { name: 'Position of Alder' }).fill('3')
    await other.click()
    await frame()
    await frame()
    expect(order()).toEqual(['Birch', 'Cedar', 'Alder', 'Daphne'])
    await expect.element(other).toHaveFocus()
  })

  describe('in a list that scrolls', () => {
    const MANY = Array.from({ length: 40 }, (_, index) => `Item ${index + 1}`)
    const scroller = () => {
      const element = document.querySelector('[data-testid="scroller"]')
      if (!element) throw new Error('Nothing scrolls')
      return element
    }
    /** How much of the item is seen, from 0 to 1. */
    const seenOf = (field: Element) => {
      const item = field.closest('li')?.getBoundingClientRect()
      const view = scroller().getBoundingClientRect()
      if (!item) throw new Error('The field is in no item')
      const top = Math.max(item.top, view.top)
      const bottom = Math.min(item.bottom, view.bottom)
      return Math.max(0, bottom - top) / item.height
    }
    const open = async () => {
      await cleanup()
      await render(
        <div
          data-testid="scroller"
          // Chrome can keep a moved item in view by itself. Not every browser does.
          style={{ height: 300, overflowY: 'auto', overflowAnchor: 'none' }}
        >
          <List
            canRemove
            names={MANY}
          />
        </div>,
      )
      await expect.element(handle('Item 1')).toHaveAttribute('aria-describedby')
    }
    afterEach(() => prefer(''))

    it.each([
      ['down', 'Item 2', 35, '', true],
      ['up', 'Item 35', 3, '', true],
      ['down with reduced motion', 'Item 2', 35, 'reduce', false],
      ['up with reduced motion', 'Item 35', 3, 'reduce', false],
    ] as const)(
      'shows an item that goes far %s',
      async (_, name, position, motion, slides) => {
        await prefer(motion)
        await open()
        const field = await type(name, String(position))
        await vi.waitFor(() => expect(order().indexOf(name)).toBe(position - 1))
        // It slides to its place, and is seen all the way.
        expect(moving().length > 0).toBe(slides)
        for (let frames = 0; frames < 20; frames++) {
          expect(seenOf(field.element())).toBeGreaterThan(0)
          await frame()
        }
        await vi.waitFor(() => expect(moving()).toEqual([]))
        expect(seenOf(field.element())).toBeCloseTo(1)
        await expect.element(field).toHaveFocus()
      },
    )

    it('stays where it is when the editor goes to another field', async () => {
      await open()
      const field = page.getByRole('textbox', {
        name: 'Position of Item 2',
        exact: true,
      })
      const other = page.getByRole('textbox', {
        name: 'Position of Item 4',
        exact: true,
      })
      await field.fill('35')
      await other.click()
      await vi.waitFor(() => expect(order()[34]).toBe('Item 2'))
      await frame()
      expect(scroller().scrollTop).toBe(0)
      await expect.element(other).toHaveFocus()
    })

    it('stays where the editor scrolls to after that', async () => {
      await open()
      await type('Item 2', '35')
      await vi.waitFor(() => expect(moving()).toEqual([]))
      expect(scroller().scrollTop).toBeGreaterThan(0)
      scroller().scrollTop = 0
      const last = page.getByRole('button', { name: 'Remove Item 40' })
      ;(last.element() as HTMLElement).click()
      await expect.element(last).not.toBeInTheDocument()
      expect(scroller().scrollTop).toBe(0)
    })
  })

  it.each([
    ['999', 'Alder', 4, ['Birch', 'Cedar', 'Daphne', 'Alder']],
    ['12345', 'Alder', 4, ['Birch', 'Cedar', 'Daphne', 'Alder']],
    ['0', 'Birch', 1, ['Birch', 'Alder', 'Cedar', 'Daphne']],
    ['-2', 'Alder', 2, ['Birch', 'Alder', 'Cedar', 'Daphne']],
  ] as const)(
    'stays in the list when "%s" is typed for %s',
    async (text, name, position, expected) => {
      await type(name, text)
      expect(order()).toEqual(expected)
      await announcement(
        `${name} moved to position ${position} of 4`,
      ).toBeInTheDocument()
    },
  )

  it.each(['02', 'last', ''])(
    'moves nothing when "%s" is typed for the second',
    async (text) => {
      await type('Birch', text)
      expect(order()).toEqual(NAMES)
      expect(reordered).not.toHaveBeenCalled()
    },
  )

  it('moves nothing when the field is only visited', async () => {
    await page.getByRole('textbox', { name: 'Position of Birch' }).click()
    await userEvent.tab()
    expect(reordered).not.toHaveBeenCalled()
  })

  it('forgets what was typed with Escape, and leaves the next one to the modal', async () => {
    const used: boolean[] = []
    const onKey = (event: KeyboardEvent) => used.push(event.defaultPrevented)
    document.addEventListener('keydown', onKey)
    const field = page.getByRole('textbox', { name: 'Position of Birch' })
    await field.fill('4')
    await userEvent.keyboard('{Escape}')
    await expect.element(field).toHaveValue('2')
    await userEvent.keyboard('{Escape}')
    document.removeEventListener('keydown', onKey)
    expect(used).toEqual([true, false])
    expect(reordered).not.toHaveBeenCalled()
  })
})
