import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import {
  SortableHandle,
  SortableList,
  SortablePosition,
} from '#components/sortable-list'
import { useSortableItem } from '#lib/sortable'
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
}

function List({ canRemove, hasOwnHandle, hasNotice, layout }: ListProps) {
  const [items, setItems] = useState(NAMES.map((name, id) => ({ id, name })))
  const list = (
    <SortableList
      layout={layout}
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
      {hasNotice && items.length < NAMES.length && (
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
const middleOf = (name: string): Point => {
  const { x, y, width, height } = handle(name).element().getBoundingClientRect()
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
  const prefer = (value: 'reduce' | '') =>
    send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value }],
    })
  const moving = () =>
    document
      .getAnimations()
      .flatMap((one) =>
        one.effect instanceof KeyframeEffect ? one.effect.getKeyframes() : [],
      )
      .filter((keyframe) => 'translate' in keyframe || 'transform' in keyframe)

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
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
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
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: '' }],
  })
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

  it('drags nothing when it moves before it has held the handle', async () => {
    const [from, to] = [middleOf('Daphne'), middleOf('Birch')]
    await finger.down(from)
    await slide(finger, from, to)
    await finger.up()
    await wait(300)

    expect(order()).toEqual(NAMES)
    expect(reordered).not.toHaveBeenCalled()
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
    const field = page.getByRole('textbox', { name: `Position of ${name}` })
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
