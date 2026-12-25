// What only a real browser knows of the editor: where the points are, what a
// drag does, what covers what, and what axe finds.
import { showTheme } from 'ui/lib/theme'
import { toast } from 'ui/lib/toast'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import type { Look } from '../src/look'
import { Story, type StoryProps } from './modal-story'
import '../src/style.css'

type Size = [width: number, height: number]
const WIDE: Size = [1230, 700]
const PHONE: Size = [352, 612]

const drawing = (width: number, height: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path fill="#d8d2c4" d="M0 0h${width}v${height}H0z"/></svg>`,
  )}`

const [CHAIR, TABLE, LAMP, VASE] = [4107, 4200, 4301, 5002] as const
const lookOf = (
  points: Look['points'],
  [width, height]: Size = [900, 600],
): Look => ({
  view: 'points',
  image: { id: 1, filename: drawing(width, height) },
  products: [CHAIR, TABLE, LAMP, VASE].map((id) => ({ id })),
  points,
})
/** The lamp is on the left, the table and the vase on the right. */
const LOOK = lookOf([
  { x: 25, y: 50, products: [LAMP] },
  { x: 75, y: 50, products: [TABLE, VASE] },
])

const saved = vi.fn<(look: Look) => void>()
const lastPoints = () => saved.mock.lastCall?.[0].points
const lastOrder = () => saved.mock.lastCall?.[0].products.map(({ id }) => id)

type Pixels = { x: number; y: number }
const boxOf = (element: Element) => element.getBoundingClientRect()
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
]
const get = (selector: string, index = 0) => {
  const element = all(selector)[index]
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
const stage = () => get('[data-slot=image-stage]')
const card = () => get('[data-slot=point-card]')
const point = (number: number) => get('[data-slot=point]', number - 1)
const label = () => document.querySelector('[data-slot=drop-label]')
const middleOf = (element: Element): Pixels => {
  const { x, y, width, height } = boxOf(element)
  return { x: x + width / 2, y: y + height / 2 }
}
/** A place of the image, in percentages, as pixels. */
const at = (x: number, y: number): Pixels => {
  const { left, top, width, height } = boxOf(stage())
  return { x: left + (width * x) / 100, y: top + (height * y) / 100 }
}
const handle = (name: string, within = '') =>
  get(`${within} [aria-label^="Move ${name}"]`)
const inCard = (name: string) => handle(name, '[data-slot=point-card]')

/** The real mouse and the real finger, which Chrome's own tools can move. */
const send = (method: string, params: object) =>
  cdp().send(method as 'Input.dispatchMouseEvent', params as never)
const buttonOf = (type: string, buttons: number) => (place: Pixels) =>
  send('Input.dispatchMouseEvent', {
    type,
    button: 'left',
    buttons,
    clickCount: 1,
    ...place,
  })
const mouse = {
  down: buttonOf('mousePressed', 1),
  move: buttonOf('mouseMoved', 1),
  up: buttonOf('mouseReleased', 0),
}
const touchOf = (type: string) => (place?: Pixels) =>
  send('Input.dispatchTouchEvent', { type, touchPoints: place ? [place] : [] })
const finger = {
  down: touchOf('touchStart'),
  move: touchOf('touchMove'),
  up: () => touchOf('touchEnd')(),
  cancel: () => touchOf('touchCancel')(),
}
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
type Tool = typeof mouse | typeof finger
const slide = async (tool: Tool, from: Pixels, to: Pixels) => {
  for (let step = 1; step <= 8; step++) {
    await tool.move({
      x: from.x + ((to.x - from.x) * step) / 8,
      y: from.y + ((to.y - from.y) * step) / 8,
    })
    await frame()
  }
}
const drag = async (tool: Tool, from: Pixels, to: Pixels) => {
  await tool.down(from)
  await slide(tool, from, to)
}
const dragAndDrop = async (tool: Tool, from: Pixels, to: Pixels) => {
  await drag(tool, from, to)
  await tool.up(to)
}
const isAtItsEnd = (scroller: HTMLElement) =>
  vi.waitFor(
    () =>
      expect(scroller.scrollLeft).toBeGreaterThanOrEqual(
        scroller.scrollWidth - scroller.clientWidth - 1,
      ),
    { timeout: 5000 },
  )
const press = async (place: Pixels) => {
  await mouse.down(place)
  await mouse.up(place)
}

const isStill = () =>
  !document.querySelector('[aria-busy=true]') &&
  !document.querySelector('.animate-pulse') &&
  !document.getAnimations().some((one) => one instanceof CSSTransition)
const open = async (
  [width, height]: Size,
  look: Look,
  props: Partial<StoryProps> = {},
) => {
  await page.viewport(width, height)
  // Notices are outside React, and a new page has none.
  toast.dismiss()
  await render(
    <Story
      look={look}
      onSave={saved}
      {...props}
    />,
  )
  await expect.poll(isStill).toBe(true)
  // The drag library is ready when it has said how to use it.
  await vi.waitFor(() =>
    expect(
      handle('Alder dining').getAttribute('aria-describedby'),
    ).toBeTruthy(),
  )
}
const showImage = async () => {
  await page.getByRole('tab', { name: 'Image' }).click()
}

const setTouch = (enabled: boolean) =>
  send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: 1 })

beforeEach(async () => {
  sessionStorage.clear()
  saved.mockClear()
  document.documentElement.lang = 'en'
  showTheme('modal')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  await setTouch(false)
})

describe('a point that is dragged', () => {
  it('goes with the pointer, and is saved where it is left', async () => {
    await open(WIDE, LOOK)
    // Not from its centre: it doesn't jump to the pointer.
    const from = at(25, 50)
    const taken = { x: from.x + 8, y: from.y - 5 }
    const to = at(40, 30)
    await drag(mouse, taken, { x: to.x + 8, y: to.y - 5 })
    expect(saved).not.toHaveBeenCalled()
    await vi.waitFor(() => {
      const now = middleOf(point(1))
      expect(now.x).toBeCloseTo(to.x, 0)
      expect(now.y).toBeCloseTo(to.y, 0)
    })
    await mouse.up({ x: to.x + 8, y: to.y - 5 })
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    expect(lastPoints()?.[0]?.x).toBeCloseTo(40, 0)
    expect(lastPoints()?.[0]?.y).toBeCloseTo(30, 0)
    expect(lastPoints()?.[0]?.products).toEqual([LAMP])
    // It was a drag, and not a press.
    expect(document.querySelector('[data-slot=point-card]')).toBeNull()
  })

  it('stays in the image when it is taken out of it', async () => {
    await open(WIDE, LOOK)
    const box = boxOf(stage())
    await dragAndDrop(mouse, at(75, 50), { x: box.right + 40, y: box.top - 30 })
    await vi.waitFor(() =>
      expect(lastPoints()?.[1]).toMatchObject({ x: 100, y: 0 }),
    )
    const drawn = boxOf(point(2))
    expect(drawn.right).toBeLessThanOrEqual(box.right)
    expect(drawn.top).toBeGreaterThanOrEqual(box.top)
  })

  it('goes back with Escape, and the modal stays open', async () => {
    await open(WIDE, LOOK)
    const closed = vi.fn()
    const onKey = (event: KeyboardEvent) =>
      event.defaultPrevented || closed(event.key)
    window.addEventListener('keydown', onKey)
    const from = middleOf(point(1))
    const to = at(40, 30)
    await drag(mouse, from, to)
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(middleOf(point(1))).toEqual(from))
    await mouse.up(to)
    window.removeEventListener('keydown', onKey)
    expect(closed).not.toHaveBeenCalled()
    expect(saved).not.toHaveBeenCalled()
    expect(document.querySelector('[data-slot=point-card]')).toBeNull()
  })

  it('never becomes one with another, and is taken away from it again', async () => {
    await open(WIDE, LOOK)
    await dragAndDrop(mouse, at(25, 50), at(75, 50))
    await vi.waitFor(() =>
      expect(lastPoints()?.map(({ products }) => products)).toEqual([
        [LAMP],
        [TABLE, VASE],
      ]),
    )
    // The selected one is on top, and is the one that moves.
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    const isFirst = point(1).getAttribute('aria-expanded') === 'true'
    await dragAndDrop(mouse, at(75, 50), at(60, 20))
    const moved = isFirst ? 0 : 1
    await vi.waitFor(() =>
      expect(Math.round(lastPoints()?.[moved]?.x ?? 0)).toBe(60),
    )
    expect(Math.round(lastPoints()?.[1 - moved]?.x ?? 0)).toBe(75)
  })

  it('hides its card meanwhile, which is then next to its new place', async () => {
    await open(WIDE, LOOK)
    await press(at(25, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    expect(boxOf(card()).left).toBeGreaterThan(middleOf(point(1)).x)
    await drag(mouse, at(25, 50), at(90, 40))
    const box = card().parentElement?.parentElement as Element
    expect(getComputedStyle(box).opacity).toBe('0')
    await mouse.up(at(90, 40))
    await vi.waitFor(() => expect(getComputedStyle(box).opacity).toBe('1'))
    expect(boxOf(card()).right).toBeLessThan(middleOf(point(1)).x)
  })

  it('moves with a finger, under two lines that show its place', async () => {
    await setTouch(true)
    await open(PHONE, LOOK)
    await showImage()
    const to = at(40, 80)
    await drag(finger, at(25, 50), to)
    await vi.waitFor(() => {
      const [across, down] = [
        ...get('[data-slot=cross]:not([class*=hidden])').children,
      ].map(middleOf)
      expect(across?.x).toBeCloseTo(to.x, 0)
      expect(down?.y).toBeCloseTo(to.y, 0)
    })
    await finger.up()
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    expect(lastPoints()?.[0]?.x).toBeCloseTo(40, 0)
    expect(document.querySelector('[data-slot=point-card]')).toBeNull()
  })

  it('goes back when the system takes the finger away', async () => {
    await setTouch(true)
    await open(PHONE, LOOK)
    await showImage()
    const from = middleOf(point(1))
    await drag(finger, from, at(40, 80))
    await finger.cancel()
    await vi.waitFor(() => expect(middleOf(point(1))).toEqual(from))
    expect(saved).not.toHaveBeenCalled()
  })

  it('scrolls a very wide image when it reaches its edge', async () => {
    await open(WIDE, {
      ...LOOK,
      image: { id: 1, filename: drawing(4000, 500) },
    })
    const scroller = stage().closest('.overflow-auto') as HTMLElement
    const { right } = boxOf(scroller)
    const from = middleOf(point(1))
    const to = { x: right - 4, y: from.y }
    await drag(mouse, from, to)
    await isAtItsEnd(scroller)
    await mouse.up(to)
    // The edge is over the grey around the image, so it is the very end of it.
    await vi.waitFor(() => expect(lastPoints()?.[0]?.x).toBe(100))
  })
})

describe('a product that is dragged from the list', () => {
  it('makes a point where it is left, and keeps its place in the list', async () => {
    await open(WIDE, LOOK)
    const to = at(50, 80)
    await drag(mouse, middleOf(handle('Alder dining')), to)
    expect(label()?.textContent).toBe('New point')
    expect(middleOf(get('[data-slot=dropped-point] > span')).x).toBeCloseTo(
      to.x,
      0,
    )
    expect(getComputedStyle(stage()).outlineStyle).toBe('solid')
    await mouse.up(to)
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    expect(lastPoints()).toEqual([
      ...LOOK.points,
      { x: expect.closeTo(50, 0), y: expect.closeTo(80, 0), products: [CHAIR] },
    ])
    expect(lastOrder()).toEqual([CHAIR, TABLE, LAMP, VASE])
    await vi.waitFor(() => expect(label()).toBeNull())
    expect(getComputedStyle(stage()).outlineStyle).toBe('none')
  })

  it('is added to the point where it is left', async () => {
    await open(WIDE, LOOK)
    const { x, y } = at(25, 50)
    await dragAndDrop(mouse, middleOf(handle('Alder dining')), { x: x + 24, y })
    await vi.waitFor(() =>
      expect(lastPoints()?.[0]).toEqual({
        x: 25,
        y: 50,
        products: [LAMP, CHAIR],
      }),
    )
  })

  it('makes no point next to one, but 30 px away it does', async () => {
    await open(WIDE, LOOK)
    const { x, y } = at(25, 50)
    await drag(mouse, middleOf(handle('Alder dining')), { x: x + 27, y })
    expect(label()?.textContent).toBe('Add to point 1')
    await slide(mouse, { x: x + 27, y }, { x: x + 30, y })
    expect(label()?.textContent).toBe('New point')
    await userEvent.keyboard('{Escape}')
    await mouse.up({ x: x + 30, y })
    await vi.waitFor(() => expect(label()).toBeNull())
    expect(saved).not.toHaveBeenCalled()
  })

  it('changes nothing on a point that has it already', async () => {
    await open(WIDE, LOOK)
    const from = middleOf(handle('Alder extendable'))
    await drag(mouse, from, at(75, 50))
    expect(label()?.textContent).toBe('Already in point 2')
    await mouse.up(at(75, 50))
    await vi.waitFor(() => expect(label()).toBeNull())
    expect(saved).not.toHaveBeenCalled()
  })

  it('is over the finger, which would hide its point', async () => {
    await setTouch(true)
    await open(WIDE, LOOK)
    const to = at(50, 80)
    await dragAndDrop(finger, middleOf(handle('Alder dining')), {
      x: to.x,
      y: to.y + 44,
    })
    await vi.waitFor(() =>
      expect(lastPoints()?.[2]).toEqual({
        x: expect.closeTo(50, 0),
        y: expect.closeTo(80, 0),
        products: [CHAIR],
      }),
    )
  })

  it('scrolls a very wide image, and is left where the image is then', async () => {
    await open(WIDE, {
      ...LOOK,
      image: { id: 1, filename: drawing(4000, 500) },
    })
    const scroller = stage().closest('.overflow-auto') as HTMLElement
    const box = boxOf(scroller)
    const to = { x: box.right - 30, y: middleOf(stage()).y }
    await drag(mouse, middleOf(handle('Alder dining')), to)
    await isAtItsEnd(scroller)
    await mouse.up(to)
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    const { x = 0, y = 0 } = lastPoints()?.[2] ?? {}
    expect(Math.abs(at(x, y).x - to.x)).toBeLessThan(3)
  })

  it('can only be ordered in the list view', async () => {
    await open(WIDE, { ...LOOK, view: 'list' })
    await drag(mouse, middleOf(handle('Alder dining')), at(50, 50))
    expect(label()).toBeNull()
    await userEvent.keyboard('{Escape}')
    await mouse.up(at(50, 50))
  })
})

describe('a product that is dragged out of a card', () => {
  it('goes to another point, which can be undone', async () => {
    await open(WIDE, LOOK)
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await drag(mouse, middleOf(inCard('Alder extendable')), at(25, 50))
    expect(label()?.textContent).toBe('Move to point 1')
    await mouse.up(at(25, 50))
    await vi.waitFor(() =>
      expect(lastPoints()?.map(({ products }) => products)).toEqual([
        [LAMP, TABLE],
        [VASE],
      ]),
    )
    await page.getByRole('button', { name: 'Undo' }).click()
    expect(lastPoints()).toEqual(LOOK.points)
  })

  it('makes a point, and its card goes with the last product of its own', async () => {
    await open(WIDE, LOOK)
    await press(at(25, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await dragAndDrop(mouse, middleOf(inCard('Kupol')), at(10, 80))
    await vi.waitFor(() =>
      expect(lastPoints()).toEqual([
        LOOK.points[1],
        {
          x: expect.closeTo(10, 0),
          y: expect.closeTo(80, 0),
          products: [LAMP],
        },
      ]),
    )
    expect(card().textContent).toMatch(/Point 2.*1 product/)
    expect(point(2).getAttribute('aria-expanded')).toBe('true')
  })

  it('is only ordered while it is over the card', async () => {
    await open(WIDE, LOOK)
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    const [from, to] = [
      middleOf(inCard('Alder extendable')),
      middleOf(inCard('Sten')),
    ]
    await drag(mouse, from, { x: to.x, y: to.y + 20 })
    expect(label()).toBeNull()
    await mouse.up({ x: to.x, y: to.y + 20 })
    await vi.waitFor(() =>
      expect(lastPoints()?.[1]?.products).toEqual([VASE, TABLE]),
    )
  })

  it('leaves the sheet with a finger', async () => {
    await setTouch(true)
    await open(PHONE, LOOK)
    await showImage()
    const place = at(75, 50)
    await finger.down(place)
    await finger.up()
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    const to = at(40, 50)
    await dragAndDrop(finger, middleOf(inCard('Alder extendable')), {
      x: to.x,
      y: to.y + 44,
    })
    await vi.waitFor(() =>
      expect(lastPoints()?.map(({ products }) => products)).toEqual([
        [LAMP],
        [VASE],
        [TABLE],
      ]),
    )
    expect(lastPoints()?.[2]?.x).toBeCloseTo(40, 0)
  })
})
