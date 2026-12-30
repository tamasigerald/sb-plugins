// What only a real browser knows of the editor: where the points are, what a
// drag does, what covers what, and what axe finds.
import axe from 'axe-core'
import { demoProxy } from 'ui/demo/proxy'
import { STOPPED } from 'ui/lib/proxy'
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
const TABLET: Size = [850, 700]
const PHONE: Size = [352, 612]
/** A phone of 375 px, also less what Storyblok takes. */
const USUAL_PHONE: Size = [325, 612]
/** The width of a phone of 320 px less what Storyblok takes. */
const SMALL: Size = [270, 440]
/** A phone on its side. */
const FLAT: Size = [794, 290]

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

/** So many that they scroll in any window. */
const LONG = [CHAIR, TABLE, LAMP, VASE, 4100, 4101, 4102, 4103, 4104, 4105]

const saved = vi.fn<(look: Look) => void>()
const lastPoints = () => saved.mock.lastCall?.[0].points
const lastOrder = () => saved.mock.lastCall?.[0].products.map(({ id }) => id)

type Pixels = { x: number; y: number }
const boxOf = (element: Element) => element.getBoundingClientRect()
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
]
const PROXY = { proxyUrl: 'https://proxy.example.com' }
/** The demo behind an address, so that a test can hold it or stop it. */
const serve = () => {
  const proxy = {
    code: undefined as string | undefined,
    wait: Promise.resolve(),
  }
  vi.stubGlobal('fetch', async (input: string | URL) => {
    await proxy.wait
    return proxy.code
      ? Response.json({ error: { code: proxy.code } }, { status: 500 })
      : Response.json(await demoProxy(String(input).split('/v1/')[1] ?? ''))
  })
  return proxy
}

const get = (selector: string, index = 0) => {
  const element = all(selector)[index]
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
const stage = () => get('[data-slot=image-stage]')
const card = () => get('[data-slot=point-card]')
const point = (number: number) => get('[data-slot=point]', number - 1)
const label = () => document.querySelector('[data-slot=drop-label]')
/** React draws what a drag changes a moment after the pointer moves. */
const labelSays = (text: string) =>
  vi.waitFor(() => expect(label()?.textContent).toBe(text))
const labelIsGone = () => vi.waitFor(() => expect(label()).toBeNull())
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
/** The width of an image that has to scroll. */
const VERY_WIDE: Size = [4000, 500]
const scrollerNow = () => stage().closest('.overflow-auto') as HTMLElement
const mark = (number: number) => point(number).firstElementChild as Element
/** What is on top there. */
const pointAt = ({ x, y }: Pixels) =>
  document.elementFromPoint(x, y)?.closest('[data-slot=point]')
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
}
const openReady = async (...args: Parameters<typeof open>) => {
  await open(...args)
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
  // What a failed test still drags would make the next ones fail too.
  await userEvent.keyboard('{Escape}')
  await mouse.up({ x: 0, y: 0 })
  document.documentElement.classList.remove('dark')
  vi.unstubAllGlobals()
  await setTouch(false)
})

describe('a point that is dragged', () => {
  it('goes with the pointer, and is saved where it is left', async () => {
    await openReady(WIDE, LOOK)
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
    await openReady(WIDE, LOOK)
    const box = boxOf(stage())
    await dragAndDrop(mouse, at(75, 50), { x: box.right + 40, y: box.top - 30 })
    await vi.waitFor(() =>
      expect(lastPoints()?.[1]).toMatchObject({ x: 100, y: 0 }),
    )
    const drawn = boxOf(point(2))
    expect(drawn.right).toBeLessThanOrEqual(box.right)
    expect(drawn.top).toBeGreaterThanOrEqual(box.top)
  })

  it('stays at the edge where it is while it goes along it', async () => {
    await openReady(WIDE, lookOf([{ x: 100, y: 50, products: [LAMP] }]))
    const from = middleOf(point(1))
    // It is drawn whole, and not where it is saved.
    expect(from.x).toBeLessThan(at(100, 50).x - 10)
    await dragAndDrop(mouse, from, { x: from.x, y: at(100, 20).y })
    await vi.waitFor(() =>
      expect(lastPoints()?.[0]).toMatchObject({
        x: 100,
        y: expect.closeTo(20, 0),
      }),
    )
  })

  it('goes back with Escape, and the modal stays open', async () => {
    await openReady(WIDE, LOOK)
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
    await openReady(WIDE, LOOK)
    await dragAndDrop(mouse, at(25, 50), at(75, 50))
    await vi.waitFor(() =>
      expect(lastPoints()?.map(({ products }) => products)).toEqual([
        [LAMP],
        [TABLE, VASE],
      ]),
    )
    // The selected one is on top, and is the one that moves.
    for (const [open, other] of [
      [1, 2],
      [2, 1],
    ] as const) {
      await press(at(75, 50))
      await vi.waitFor(() =>
        expect(point(open).getAttribute('aria-expanded')).toBe('true'),
      )
      expect(point(other).getAttribute('aria-expanded')).toBe('false')
      expect(pointAt(at(75, 50))).toBe(point(open))
    }
    await dragAndDrop(mouse, at(75, 50), at(60, 20))
    await vi.waitFor(() =>
      expect(Math.round(lastPoints()?.[1]?.x ?? 0)).toBe(60),
    )
    expect(Math.round(lastPoints()?.[0]?.x ?? 0)).toBe(75)
  })

  it('shows no lines with the mouse, and leaves the card of another', async () => {
    await openReady(WIDE, LOOK)
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await drag(mouse, at(25, 50), at(35, 40))
    expect(
      document.querySelector('[data-slot=cross]:not([class*=hidden])'),
    ).toBeNull()
    const box = card().parentElement?.parentElement as Element
    expect(getComputedStyle(box).opacity).toBe('1')
    await mouse.up(at(35, 40))
  })

  it('is never left where nobody sees it', async () => {
    await openReady(
      WIDE,
      lookOf([{ x: 50, y: 50, products: [LAMP] }], VERY_WIDE),
    )
    const scroller = scrollerNow()
    scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2
    const from = middleOf(point(1))
    // Over the list, and before the image could scroll that far.
    await dragAndDrop(mouse, from, { x: 60, y: from.y })
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    expect(scroller.scrollLeft).toBeGreaterThan(100)
    expect(middleOf(point(1)).x).toBeGreaterThanOrEqual(
      boxOf(scroller).left - 1,
    )
  })

  it('scrolls nothing when it goes away from an edge', async () => {
    await openReady(
      WIDE,
      lookOf([{ x: 50, y: 50, products: [LAMP] }], VERY_WIDE),
    )
    const scroller = scrollerNow()
    const { left } = boxOf(scroller)
    scroller.scrollLeft += middleOf(point(1)).x - left - 20
    const before = scroller.scrollLeft
    expect(before).toBeGreaterThan(100)
    const from = middleOf(point(1))
    const to = { x: from.x + 10, y: from.y }
    await drag(mouse, from, to)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(scroller.scrollLeft).toBe(before)
    await mouse.up(to)
  })

  it('hides its card meanwhile, which is then next to its new place', async () => {
    await openReady(WIDE, LOOK)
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
    await openReady(PHONE, LOOK)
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
    await openReady(PHONE, LOOK)
    await showImage()
    const from = middleOf(point(1))
    await drag(finger, from, at(40, 80))
    await finger.cancel()
    await vi.waitFor(() => expect(middleOf(point(1))).toEqual(from))
    expect(saved).not.toHaveBeenCalled()
  })

  it('scrolls a very wide image when it reaches its edge', async () => {
    await openReady(WIDE, {
      ...LOOK,
      image: { id: 1, filename: drawing(4000, 500) },
    })
    const scroller = stage().closest('.overflow-auto') as HTMLElement
    const { right } = boxOf(scroller)
    const from = middleOf(point(1))
    const to = { x: right - 4, y: from.y }
    await drag(mouse, from, to)
    await isAtItsEnd(scroller)
    // It stays under the pointer while the image goes.
    await vi.waitFor(() =>
      expect(middleOf(point(1)).x).toBeGreaterThan(to.x - 60),
    )
    await mouse.up(to)
    // The edge is over the grey around the image, so it is the very end of it.
    await vi.waitFor(() => expect(lastPoints()?.[0]?.x).toBe(100))
  })
})

describe('a product that is dragged from the list', () => {
  it('makes a point where it is left, and keeps its place in the list', async () => {
    await openReady(WIDE, LOOK)
    const to = at(50, 80)
    await drag(mouse, middleOf(handle('Alder dining')), to)
    await labelSays('New point')
    await vi.waitFor(() =>
      expect(middleOf(get('[data-slot=dropped-point] > span')).x).toBeCloseTo(
        to.x,
        0,
      ),
    )
    expect(getComputedStyle(stage()).outlineStyle).toBe('solid')
    await mouse.up(to)
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    expect(lastPoints()).toEqual([
      ...LOOK.points,
      { x: expect.closeTo(50, 0), y: expect.closeTo(80, 0), products: [CHAIR] },
    ])
    expect(lastOrder()).toEqual([CHAIR, TABLE, LAMP, VASE])
    await vi.waitFor(() =>
      expect(get('#announcements').textContent).toMatch(
        /^Alder dining.* added to point 3$/,
      ),
    )
    await labelIsGone()
    expect(getComputedStyle(stage()).outlineStyle).toBe('none')
  })

  it('is added to the point where it is left', async () => {
    await openReady(WIDE, LOOK)
    const { x, y } = at(25, 50)
    const to = { x: x + 24, y }
    await drag(mouse, middleOf(handle('Alder dining')), to)
    // The point that takes it is bigger.
    await vi.waitFor(() => expect(getComputedStyle(mark(1)).scale).toBe('1.25'))
    expect(getComputedStyle(mark(2)).scale).toBe('none')
    await mouse.up(to)
    await vi.waitFor(() =>
      expect(lastPoints()?.[0]).toEqual({
        x: 25,
        y: 50,
        products: [LAMP, CHAIR],
      }),
    )
  })

  it('makes no point next to one, but 30 px away it does', async () => {
    await openReady(WIDE, LOOK)
    const { x, y } = at(25, 50)
    await drag(mouse, middleOf(handle('Alder dining')), { x: x + 27, y })
    await labelSays('Add to point 1')
    await slide(mouse, { x: x + 27, y }, { x: x + 30, y })
    await labelSays('New point')
    await userEvent.keyboard('{Escape}')
    await mouse.up({ x: x + 30, y })
    await labelIsGone()
    expect(saved).not.toHaveBeenCalled()
  })

  it('is the first one of the new point where it is left', async () => {
    await openReady(WIDE, LOOK)
    await press(at(50, 80))
    await vi.waitFor(() => expect(card()).toBeVisible())
    const circle = middleOf(get('[data-slot=new-point] > span'))
    const to = { x: circle.x - 20, y: circle.y + 15 }
    await drag(mouse, middleOf(handle('Alder dining')), to)
    await labelSays('New point')
    await vi.waitFor(() =>
      expect(middleOf(get('[data-slot=dropped-point] > span'))).toEqual(circle),
    )
    await mouse.up(to)
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    expect(lastPoints()).toEqual([
      ...LOOK.points,
      { x: expect.closeTo(50, 0), y: expect.closeTo(80, 0), products: [CHAIR] },
    ])
    await vi.waitFor(() =>
      expect(card().textContent).toMatch(/Point 3.*1 product/),
    )
    expect(document.querySelector('[data-slot=new-point]')).toBeNull()
  })

  it('makes another point when it is left far from the new one', async () => {
    await openReady(WIDE, LOOK)
    await press(at(50, 80))
    await vi.waitFor(() => expect(card()).toBeVisible())
    const { x, y } = middleOf(get('[data-slot=new-point] > span'))
    await dragAndDrop(mouse, middleOf(handle('Alder dining')), { x: x - 30, y })
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(middleOf(point(3)).x).toBeCloseTo(x - 30, 0))
    expect(document.querySelector('[data-slot=new-point]')).toBeTruthy()
  })

  it('changes nothing on a point that has it already', async () => {
    await openReady(WIDE, LOOK)
    const from = middleOf(handle('Alder extendable'))
    await drag(mouse, from, at(75, 50))
    await labelSays('Already in point 2')
    await mouse.up(at(75, 50))
    await labelIsGone()
    expect(saved).not.toHaveBeenCalled()
  })

  it('is over the finger, which would hide its point', async () => {
    await setTouch(true)
    await openReady(WIDE, LOOK)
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
    await openReady(WIDE, {
      ...LOOK,
      image: { id: 1, filename: drawing(4000, 500) },
    })
    const scroller = stage().closest('.overflow-auto') as HTMLElement
    const box = boxOf(scroller)
    const to = { x: box.right - 30, y: middleOf(stage()).y }
    await drag(mouse, middleOf(handle('Alder dining')), to)
    await isAtItsEnd(scroller)
    await vi.waitFor(() =>
      expect(
        Math.abs(middleOf(get('[data-slot=dropped-point] > span')).x - to.x),
        // It is drawn whole, and the pointer is almost at the end of the image.
      ).toBeLessThan(16),
    )
    await mouse.up(to)
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce())
    const { x = 0, y = 0 } = lastPoints()?.[2] ?? {}
    expect(Math.abs(at(x, y).x - to.x)).toBeLessThan(3)
  })

  it('makes no point next to the image, nor where the list covers it', async () => {
    await openReady(WIDE, LOOK)
    const box = boxOf(stage())
    const from = middleOf(handle('Alder dining'))
    await drag(mouse, from, { x: box.left - 8, y: box.top + 100 })
    expect(label()).toBeNull()
    await slide(mouse, { x: box.left - 8, y: box.top + 100 }, middleOf(stage()))
    await labelSays('New point')
    await userEvent.keyboard('{Escape}')
    await mouse.up(middleOf(stage()))
  })

  it('is ordered over the list, also when the image goes on under it', async () => {
    await openReady(WIDE, lookOf([], VERY_WIDE))
    scrollerNow().scrollLeft = 500
    expect(boxOf(stage()).left).toBeLessThan(0)
    const y = middleOf(stage()).y
    const from = middleOf(handle('Alder dining'))
    await drag(mouse, from, { x: from.x + 10, y })
    expect(label()).toBeNull()
    await userEvent.keyboard('{Escape}')
    await mouse.up({ x: from.x + 10, y })
    expect(saved).not.toHaveBeenCalled()
  })

  it('can only be ordered in the list view', async () => {
    await openReady(WIDE, { ...LOOK, view: 'list' })
    await drag(mouse, middleOf(handle('Alder dining')), at(50, 50))
    expect(label()).toBeNull()
    await userEvent.keyboard('{Escape}')
    await mouse.up(at(50, 50))
  })
})

it.each<[string, Size, number]>([
  ['a usual window', [768, 612], 20],
  ['a low one, with its title', [794, 330], 110],
])(
  'drops a product where it is taken when the list is scrolled, in %s',
  async (_, size, scrolled) => {
    await openReady(size, {
      ...LOOK,
      products: LONG.map((id) => ({ id })),
    })
    const rows = () => all('[data-slot=sortable-item]')
    // Where there is little height, all of the pane scrolls, and not only the list.
    let pane = rows()[0]?.parentElement as HTMLElement
    while (getComputedStyle(pane).overflowY !== 'auto') {
      pane = pane.parentElement as HTMLElement
    }
    pane.scrollTop = scrolled
    // The browser chooses then which product it keeps in place.
    await frame()
    await frame()
    const handles = rows().map((row) =>
      middleOf(row.querySelector('[data-slot=sortable-handle]') as Element),
    )
    // The first one that is seen. Dragged down, the edge doesn't scroll the list.
    const index = handles.findIndex(({ y }) => y > boxOf(pane).top)
    const [from, to] = handles.slice(index) as [Pixels, Pixels]
    await drag(mouse, from, to)
    // Long enough for it to go back, if the products moved under the pointer.
    for (let count = 0; count < 20; count++) {
      await frame()
      expect(pane.scrollTop).toBe(scrolled)
    }
    await mouse.up(to)
    const others = LONG.toSpliced(index, 1)
    await vi.waitFor(() =>
      expect(lastOrder()).toEqual(
        others.toSpliced(index + 1, 0, LONG[index] as number),
      ),
    )
  },
)

describe('a row that the pointer is over', () => {
  const over = (name: string, pointerType: string) =>
    handle(name)
      .closest('[data-slot=sortable-item]')
      ?.dispatchEvent(
        new PointerEvent('pointerover', { bubbles: true, pointerType }),
      )
  const scales = () => [1, 2].map((one) => getComputedStyle(mark(one)).scale)

  it('lights its points, until the pointer leaves the list', async () => {
    await openReady(WIDE, LOOK)
    await mouse.up(at(50, 5))
    await userEvent.hover(handle('Alder extendable'))
    await expect.poll(scales).toEqual(['none', '1.25'])
    await userEvent.hover(get('main h1'))
    await expect.poll(scales).toEqual(['none', 'none'])
  })

  it('lights nothing with a finger, which would leave it on', async () => {
    await openReady(WIDE, LOOK)
    over('Alder extendable', 'touch')
    await frame()
    await expect.poll(isStill).toBe(true)
    expect(scales()).toEqual(['none', 'none'])
  })
})

describe('a product that is dragged out of a card', () => {
  it('that is moved with the keyboard goes back with Escape, and the card stays', async () => {
    await openReady(WIDE, LOOK)
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await vi.waitFor(() =>
      expect(
        inCard('Alder extendable').getAttribute('aria-describedby'),
      ).toBeTruthy(),
    )
    inCard('Alder extendable').focus()
    await userEvent.keyboard(' ')
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('picked up, position 1 of 2'),
    )
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() =>
      expect(document.querySelector('[data-dnd-dragging]')).toBeNull(),
    )
    expect(card()).toBeVisible()
    expect(saved).not.toHaveBeenCalled()
  })

  it('has its label inside the window at any edge', async () => {
    const tall = lookOf([{ x: 50, y: 98, products: [LAMP] }], [400, 800])
    await openReady(TABLET, tall)
    await press(at(50, 98))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    // The image moved up above the sheet, so it is at the top of the window.
    const to = {
      x: boxOf(stage()).right - 6,
      y: boxOf(get('main > header')).bottom + 4,
    }
    await drag(mouse, middleOf(inCard('Kupol')), to)
    await labelSays('New point')
    await vi.waitFor(() => {
      const { left, right, top } = boxOf(label() as Element)
      expect(top).toBeGreaterThan(to.y)
      expect(right).toBeLessThan(to.x)
      expect(left).toBeGreaterThanOrEqual(0)
    })
    await userEvent.keyboard('{Escape}')
    await mouse.up(to)
  })

  it('makes no point over the bar, where the image goes under it', async () => {
    await openReady(
      PHONE,
      lookOf([{ x: 50, y: 95, products: [LAMP] }], [500, 700]),
    )
    await showImage()
    point(1).click()
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    const { x } = middleOf(stage())
    const bar = boxOf(get('[role=tablist]'))
    const to = { x, y: bar.top + bar.height / 2 }
    // The image is there, and nobody sees it.
    expect(boxOf(stage()).top).toBeLessThan(to.y)
    await drag(mouse, middleOf(inCard('Kupol')), to)
    await labelIsGone()
    await userEvent.keyboard('{Escape}')
    await mouse.up(to)
  })

  it('goes to another point, which can be undone', async () => {
    await openReady(WIDE, LOOK)
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await drag(mouse, middleOf(inCard('Alder extendable')), at(25, 50))
    await labelSays('Move to point 1')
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
    await openReady(WIDE, LOOK)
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

  it('closes the picker of its new point with the undo', async () => {
    await openReady(WIDE, LOOK)
    await press(at(25, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await dragAndDrop(mouse, middleOf(inCard('Kupol')), at(10, 80))
    await vi.waitFor(() => expect(card().textContent).toMatch(/Point 2/))
    await page.getByRole('button', { name: 'Add from Centra' }).click()
    const title = () => get('main h1').textContent
    await vi.waitFor(() => expect(title()).toBe('Add to point 2'))
    await page.getByRole('button', { name: 'Undo' }).click()
    await vi.waitFor(() => expect(title()).toBe('Edit look'))
    expect(lastPoints()).toEqual(LOOK.points)
    expect(document.activeElement?.textContent).toBe('Products')
  })

  it('leaves the focus on the image of a phone after that undo', async () => {
    await openReady(PHONE, LOOK)
    await showImage()
    await press(at(25, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    await dragAndDrop(mouse, middleOf(inCard('Kupol')), at(60, 20))
    await vi.waitFor(() => expect(card().textContent).toMatch(/Point 2/))
    get('[data-slot=point-card] button:not([aria-label])').click()
    await vi.waitFor(() =>
      expect(get('main h1').textContent).toBe('Add to point 2'),
    )
    await page.getByRole('button', { name: 'Undo' }).click()
    await vi.waitFor(() => expect(get('main h1').textContent).toBe('Edit look'))
    expect(lastPoints()).toEqual(LOOK.points)
    expect(document.activeElement).toBe(get('[role=application]'))
  })

  it('leaves the card open at its point, where another one stays', async () => {
    await openReady(WIDE, LOOK)
    await press(at(75, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await dragAndDrop(mouse, middleOf(inCard('Alder extendable')), at(10, 80))
    await vi.waitFor(() => expect(point(3)).toBeVisible())
    expect(card().textContent).toMatch(/Point 2.*1 product/)
    expect(point(3).getAttribute('aria-expanded')).toBe('false')
  })

  it('is only ordered while it is over the card', async () => {
    await openReady(WIDE, LOOK)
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
    await openReady(PHONE, LOOK)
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

describe('a press on the image', () => {
  /** A square, a tall one, a usual one, and one that has to scroll. */
  const PROPORTIONS: Size[] = [
    [500, 500],
    [400, 1000],
    [900, 600],
    [4000, 500],
  ]
  const CORNERS = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 0, y: 100 },
    { x: 100, y: 100 },
  ]

  it.each(
    PROPORTIONS.flatMap((size) =>
      [WIDE, TABLET].map((modal) => [size.join(' × '), modal[0], size, modal]),
    ) as [string, number, Size, Size][],
  )(
    'makes a point in each corner of an image of %s, in %i px',
    async (_, __, size, modal) => {
      await openReady(modal, lookOf([], size))
      for (const corner of CORNERS) {
        const scroller = stage().closest('.overflow-auto') as HTMLElement
        scroller.scrollLeft = corner.x === 0 ? 0 : scroller.scrollWidth
        const { x, y } = at(corner.x, corner.y)
        const inside = {
          x: x + (corner.x === 0 ? 1 : -1),
          y: y + (corner.y === 0 ? 1 : -1),
        }
        await press(inside)
        await vi.waitFor(() => expect(card()).toBeVisible())
        get('[data-slot=point-card] [data-choice]').click()
        await vi.waitFor(() => {
          const { x, y } = lastPoints()?.at(-1) ?? { x: -1, y: -1 }
          expect(Math.abs(x - corner.x)).toBeLessThan(0.7)
          expect(Math.abs(y - corner.y)).toBeLessThan(0.7)
        })
        await userEvent.keyboard('{Escape}')
        await vi.waitFor(() =>
          expect(document.querySelector('[data-slot=point-card]')).toBeNull(),
        )
        await expect.poll(isStill).toBe(true)
      }
      expect(lastPoints()).toHaveLength(4)
      // They are drawn whole, inside the image.
      const { left, right, top, bottom } = boxOf(stage())
      for (const box of all('[data-slot=point]').map(boxOf)) {
        expect(box.left).toBeGreaterThanOrEqual(left)
        expect(box.right).toBeLessThanOrEqual(right)
        expect(box.top).toBeGreaterThanOrEqual(top)
        expect(box.bottom).toBeLessThanOrEqual(bottom)
      }
    },
  )

  it('keeps each point on the same thing at any size', async () => {
    await openReady(WIDE, LOOK)
    for (const [width, height] of [WIDE, TABLET, [1000, 500], [1800, 1100]]) {
      await page.viewport(width as number, height as number)
      await vi.waitFor(() => {
        const [now, place] = [middleOf(point(2)), at(75, 50)]
        expect(now.x).toBeCloseTo(place.x, 0)
        expect(now.y).toBeCloseTo(place.y, 0)
      })
    }
  })
})

describe('the sizes', () => {
  it('has the list in 400 px next to all of the image', async () => {
    await openReady(WIDE, LOOK)
    const image = boxOf(stage())
    expect(boxOf(get('[role=application]')).width).toBe(image.width)
    expect(image.left).toBeGreaterThan(400)
    expect(image.width / image.height).toBeCloseTo(1.5, 2)
    expect(image.bottom).toBeLessThanOrEqual(700)
    expect(document.querySelector('[role=tab]')).toBeNull()
  })

  it.each([
    ['at the right', 90],
    ['at the left', 10],
    ['in the middle', 50],
  ])('has the card of a point %s next to it, and inside', async (_, x) => {
    const y = 95
    await openReady(WIDE, lookOf([{ x, y, products: [LAMP] }]))
    await press(at(x, y))
    await vi.waitFor(() => expect(card()).toBeVisible())
    const [box, mark] = [boxOf(card()), boxOf(point(1))]
    expect(box.width).toBe(320)
    const gap = x > 50 ? mark.left - box.right : box.left - mark.right
    expect(Math.abs(gap - 12)).toBeLessThan(1)
    expect(box.right).toBeLessThanOrEqual(1230)
    expect(box.bottom).toBeLessThanOrEqual(700)
    expect(box.left).toBeGreaterThanOrEqual(400)
  })

  it.each([
    ['over it', 85],
    ['under it', 15],
  ])('has the card %s where neither side has room', async (_, y) => {
    await openReady([1000, 700], lookOf([{ x: 50, y, products: [LAMP] }]))
    await press(at(50, y))
    await vi.waitFor(() => expect(card()).toBeVisible())
    const [box, drawn] = [boxOf(card()), boxOf(point(1))]
    if (y > 50) expect(box.bottom).toBeLessThanOrEqual(drawn.top)
    else expect(box.top).toBeGreaterThanOrEqual(drawn.bottom)
    expect(box.left).toBeGreaterThanOrEqual(400)
    expect(box.right).toBeLessThanOrEqual(1000)
  })

  it('has the card of a new point next to it, and it follows a scroll', async () => {
    await openReady(WIDE, lookOf([], VERY_WIDE))
    await press({ ...middleOf(stage()), x: 700 })
    await vi.waitFor(() => expect(card()).toBeVisible())
    const box = card().parentElement?.parentElement as Element
    expect(getComputedStyle(box).opacity).toBe('1')
    const { left } = boxOf(card())
    scrollerNow().scrollLeft += 100
    await vi.waitFor(() =>
      expect(boxOf(card()).left).toBeCloseTo(left - 100, 0),
    )
  })

  it('moves the image nowhere for a point that is seen over the sheet', async () => {
    await openReady(
      TABLET,
      lookOf([{ x: 50, y: 2, products: [LAMP] }], [400, 800]),
    )
    const before = boxOf(stage())
    await press(at(50, 4))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    expect(boxOf(stage()).top).toBe(before.top)
  })

  it('keeps its sizes under the picker, where nobody sees or reaches it', async () => {
    await openReady(WIDE, LOOK)
    const before = boxOf(stage())
    await page.getByRole('button', { name: 'Add products' }).click()
    await expect.element(page.getByRole('searchbox')).toBeVisible()
    expect(stage().checkVisibility({ visibilityProperty: true })).toBe(false)
    expect(stage().closest('[inert]')).not.toBeNull()
    expect(boxOf(stage()).toJSON()).toEqual(before.toJSON())
  })

  it('opens a sheet in 850 px, and the image keeps its size with the point over it', async () => {
    await openReady(TABLET, lookOf([{ x: 50, y: 98, products: [LAMP] }]))
    const before = boxOf(stage())
    await press(at(50, 98))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    const [after, sheet, mark] = [stage(), card(), point(1)].map(boxOf)
    expect(after?.width).toBe(before.width)
    expect(after?.height).toBe(before.height)
    expect(mark?.bottom).toBeLessThanOrEqual(sheet?.top ?? 0)
    expect(sheet?.width).toBe(450)
  })

  it('has a very wide image at least 200 px high', async () => {
    await openReady(PHONE, lookOf([], [4000, 400]))
    await showImage()
    expect(boxOf(stage()).height).toBeGreaterThanOrEqual(200)
  })

  it('leaves room to the image and the list where there is little height', async () => {
    await openReady(FLAT, LOOK)
    get('[data-slot=image-stage]').scrollIntoView({ block: 'end' })
    const { top, bottom } = boxOf(point(1))
    expect(top).toBeGreaterThan(56)
    expect(bottom).toBeLessThan(290)
    point(1).click()
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
    // The sheet is over all of the image.
    expect(boxOf(card()).height).toBeGreaterThan(150)
  })

  it.each([
    [239, false],
    [240, true],
  ])('in %i px of height, shows the version: %s', async (height, isShown) => {
    await openReady([700, height], LOOK)
    expect(get('[data-slot=version-line]').checkVisibility()).toBe(isShown)
  })

  it('has all of "Add products" in view on a phone on its side', async () => {
    await setTouch(true)
    // With the toolbars of Safari.
    await openReady([700, 191], LOOK)
    const add = page.getByRole('button', { name: 'Add products' }).element()
    const { top, bottom } = boxOf(add)
    expect(top).toBeGreaterThanOrEqual(boxOf(get('[role=tablist]')).bottom)
    expect(bottom).toBeLessThanOrEqual(191)
    const { x } = middleOf(add)
    expect(add.contains(document.elementFromPoint(x, bottom - 1))).toBe(true)
  })

  it.each([
    ['of the list', WIDE, false],
    ['on a phone', PHONE, false],
    ['of the image', PHONE, true],
  ] as const)(
    'moves nothing %s when the products arrive',
    async (_, size, isImage) => {
      const proxy = serve()
      let answer = () => {}
      proxy.wait = new Promise((resolve) => {
        answer = resolve
      })
      await open(size, LOOK, { options: PROXY })
      if (isImage) await showImage()
      const boxesNow = () =>
        [
          ...all('[data-slot=sortable-item]'),
          ...all('[data-slot=point]'),
          stage(),
        ].map((one) => {
          const { top, left, height } = boxOf(one)
          return [top, left, height]
        })
      await vi.waitFor(() =>
        expect(document.querySelector('.animate-pulse')).toBeTruthy(),
      )
      await vi.waitFor(() =>
        expect(get('[data-slot=image-stage] img').className).not.toContain(
          'opacity-0',
        ),
      )
      const before = boxesNow()
      answer()
      await expect.poll(isStill).toBe(true)
      expect(boxesNow()).toEqual(before)
    },
  )
})

describe('the switch of the view on a phone', () => {
  const manyOf = (count: number) =>
    lookOf(
      Array.from({ length: count }, (_, index) => ({
        x: 5 + index * 7,
        y: 50,
        products: [LAMP],
      })),
    )

  const control = () => get('[aria-label="The store shows"]')
  const isNeverMoved = async (title: string) => {
    const boxes = () => [control(), stage()].map((one) => boxOf(one).toJSON())
    const before = boxes()
    for (const [name, heading] of [
      ['List', 'Shown as a list'],
      ['Points', title],
    ] as const) {
      await page.getByRole('button', { name, exact: true }).click()
      await expect
        .element(page.getByRole('heading', { name: heading, exact: true }))
        .toBeVisible()
      expect(boxes()).toEqual(before)
    }
  }
  /** Of the words, and not of the room that they have. */
  const wordsOf = (element: Element) => {
    const words = document.createRange()
    words.selectNodeContents(element)
    return words.getBoundingClientRect()
  }
  const titleOf = (count: number) =>
    ({ 0: 'No points yet', 1: '1 point' })[count] ?? `${count} points`

  it.each([
    ['the mouse', 1],
    ['the mouse', 2],
    ['the mouse', 12],
    ['a finger', 2],
    ['a finger', 12],
  ])('moves nothing with %s and %i points', async (tool, count) => {
    await setTouch(tool === 'a finger')
    await openReady(USUAL_PHONE, manyOf(count))
    await showImage()
    await isNeverMoved(titleOf(count))
  })

  /** Of the invented products, without the lamp, which is in the points. */
  const UNPLACED = [
    ...[4100, 4101, 4102, 4103, 4104, 4105, 4106, 4107],
    ...[4200, 4201, 4202, 4203],
  ]
  it.each(
    ['a finger', 'the mouse'].flatMap((tool) =>
      [270, 300, 319, 325].flatMap((width) =>
        [0, 1, 12].map((count) => [tool, width, count] as const),
      ),
    ),
  )(
    'moves nothing with %s in %i px, with %i points and 12 unplaced products',
    async (tool, width, count) => {
      await setTouch(tool === 'a finger')
      await openReady([width, 612], {
        ...manyOf(count),
        products: [...UNPLACED, ...(count ? [LAMP] : [])].map((id) => ({ id })),
      })
      await showImage()
      await isNeverMoved(titleOf(count))
      const text = page.getByText(
        '12 unplaced. Press the image to add a point.',
      )
      const line = boxOf(text.element())
      const header = control().parentElement as HTMLElement
      if (width < 320) {
        expect(line.height).toBe(16)
        expect(line.width).toBe(width - 32)
        expect(line.top).toBeGreaterThanOrEqual(boxOf(control()).bottom)
        expect(boxOf(header).height).toBe(85)
        const words = wordsOf(
          page.getByRole('heading', { name: titleOf(count) }).element(),
        )
        const middle = words.y + words.height / 2
        expect(Math.abs(middle - middleOf(control()).y)).toBeLessThan(1)
      } else {
        expect(line.right).toBeLessThanOrEqual(boxOf(control()).left)
      }
    },
  )

  it('keeps the text next to the title in 270 px, also without the switch', async () => {
    await openReady([270, 612], manyOf(2), { options: { view: 'points' } })
    await showImage()
    const title = page.getByRole('heading', { name: '2 points' }).element()
    const text = page.getByText(/Press the image to add a point/).element()
    // The words are 19 px high, in a line of 24.
    expect(boxOf(text).top - wordsOf(title).bottom).toBeLessThan(8)
  })
})

describe('a notice over the sheet of a point', () => {
  /** Enough products to scroll, two of them in the point. */
  const MANY: Look = {
    ...lookOf([{ x: 50, y: 50, products: [LAMP, VASE] }]),
    products: [CHAIR, TABLE, LAMP, VASE, 4108, 4109, 4110, 4111].map((id) => ({
      id,
    })),
  }
  const sheet = () => get('[data-slot=point-card] .overflow-y-auto')
  const notice = () => get('[data-sonner-toast]')
  const add = () =>
    page.getByRole('button', { name: 'Add from Centra' }).element()
  const openPoint = async (size: Size, look = MANY) => {
    await openReady(size, look)
    if (size[0] < 768) await showImage()
    point(1).click()
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
  }
  const takeOut = () => get('[data-slot=point-card] [aria-label^="Take "]')
  const noticeIsThere = async () => {
    await vi.waitFor(() => expect(notice()).toBeVisible())
    await expect.poll(isStill).toBe(true)
  }

  it.each<[string, Size]>([
    ['a finger', SMALL],
    ['a finger', [270, 612]],
    ['a finger', USUAL_PHONE],
    ['a finger', PHONE],
    ['the mouse', [270, 612]],
    ['the mouse', PHONE],
    ['the mouse', TABLET],
  ])('leaves "Add from Centra" to %s, in %j', async (tool, size) => {
    const isTouch = tool === 'a finger'
    await setTouch(isTouch)
    await openPoint(size)
    takeOut().click()
    await noticeIsThere()
    sheet().scrollTop = sheet().scrollHeight
    const box = boxOf(add())
    expect(box.top).toBeGreaterThanOrEqual(boxOf(sheet()).top)
    expect(box.bottom).toBeLessThanOrEqual(boxOf(notice()).top)
    expect(boxOf(sheet()).bottom - box.bottom).toBeCloseTo(isTouch ? 64 : 72, 0)
    // Its lowest part is what a notice covers first.
    const place = { x: middleOf(add()).x, y: box.bottom - 2 }
    if (isTouch) {
      await finger.down(place)
      await finger.up()
    } else await press(place)
    await vi.waitFor(() =>
      expect(get('main h1').textContent).toBe('Add to point 1'),
    )
  })

  /** Takes three products out of a point that has four. */
  const takeOutThree = async (size: Size) => {
    const products = [LAMP, VASE, CHAIR, TABLE]
    await openPoint(size, {
      ...MANY,
      points: [{ x: 50, y: 50, products }],
    })
    for (const left of [3, 2, 1]) {
      takeOut().click()
      await vi.waitFor(() =>
        expect(lastPoints()?.[0]?.products).toHaveLength(left),
      )
    }
    await vi.waitFor(() => expect(all('[data-sonner-toast]')).toHaveLength(3))
    await noticeIsThere()
  }
  const seenNotices = () =>
    all('[data-sonner-toast]').filter((one) =>
      one.checkVisibility({ visibilityProperty: true }),
    )

  it.each<[string, Size]>([
    ['a finger', [270, 612]],
    ['a finger', USUAL_PHONE],
    ['a finger', PHONE],
    ['the mouse', TABLET],
    ['the mouse', [959, 700]],
  ])(
    'leaves "Add from Centra" to %s after three products are taken out, in %j',
    async (tool, size) => {
      await setTouch(tool === 'a finger')
      await takeOutThree(size)
      expect(seenNotices()).toEqual([notice()])
      sheet().scrollTop = sheet().scrollHeight
      const { bottom } = boxOf(add())
      expect(bottom).toBeLessThanOrEqual(boxOf(notice()).top)
      const { x } = middleOf(add())
      const onTop = document.elementFromPoint(x, bottom - 2)
      expect(add().contains(onTop)).toBe(true)
    },
  )

  it('gives back the "Undo" of an older notice when the newest goes away', async () => {
    await takeOutThree(PHONE)
    await page.getByRole('button', { name: 'Undo' }).click()
    await vi.waitFor(() => expect(all('[data-sonner-toast]')).toHaveLength(2))
    expect(seenNotices()).toEqual([notice()])
    await page.getByRole('button', { name: 'Undo' }).click()
    await vi.waitFor(() => expect(lastPoints()?.[0]?.products).toHaveLength(3))
  })

  it('keeps all the notices where the card is next to its point', async () => {
    await takeOutThree([960, 700])
    expect(seenNotices()).toHaveLength(3)
  })

  it('moves nothing when it goes away', async () => {
    await setTouch(true)
    await openPoint(PHONE)
    takeOut().click()
    await noticeIsThere()
    sheet().scrollTop = sheet().scrollHeight
    const before = boxOf(add()).toJSON()
    toast.dismiss()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-sonner-toast]')).toBeNull(),
    )
    expect(boxOf(add()).toJSON()).toEqual(before)
  })

  it.each<[Size]>([[[270, 612]], [USUAL_PHONE], [PHONE], [TABLET]])(
    'never covers what has the focus of the keyboard, in %j',
    async (size) => {
      await openPoint(size)
      takeOut().focus()
      await userEvent.keyboard('{Enter}')
      await noticeIsThere()
      const seen: string[] = []
      while (document.activeElement !== add()) {
        await userEvent.tab()
        const now = document.activeElement as HTMLElement
        expect(card().contains(now)).toBe(true)
        const { bottom } = boxOf(now.closest('label') ?? now)
        seen.push(now.ariaLabel ?? now.dataset.choice ?? 'the button')
        expect(bottom, seen.at(-1)).toBeLessThanOrEqual(boxOf(notice()).top)
      }
      expect(seen.length).toBeGreaterThan(7)
    },
  )

  it.each<[Size]>([[SMALL], [[270, 300]], [FLAT], [[700, 240]], [[700, 191]]])(
    'keeps in view what has the focus of the keyboard, in %j',
    async (size) => {
      await openPoint(size)
      takeOut().focus()
      while (document.activeElement !== add()) {
        await userEvent.tab()
        const now = document.activeElement as HTMLElement
        const view = boxOf(sheet())
        const name = now.ariaLabel ?? now.dataset.choice ?? 'the button'
        const middle = middleOf(now).y
        expect(middle, name).toBeGreaterThanOrEqual(view.top)
        expect(middle, name).toBeLessThanOrEqual(view.bottom)
      }
    },
  )

  it('leaves a card next to its point as it is', async () => {
    await openPoint(WIDE)
    sheet().scrollTop = sheet().scrollHeight
    expect(boxOf(sheet()).bottom - boxOf(add()).bottom).toBe(12)
  })
})

describe('a product that is ticked in a new point on a phone', () => {
  /** Of the invented products, enough to scroll. */
  const MANY = [CHAIR, TABLE, LAMP, VASE, 4108, 4109, 4110, 4111]
  const sheet = () => get('[data-slot=point-card] .overflow-y-auto')
  const choice = (id: number) => get(`[data-choice="${id}"]`)
  const openNew = async () => {
    await setTouch(true)
    await openReady(USUAL_PHONE, {
      ...lookOf([]),
      products: MANY.map((id) => ({ id })),
    })
    await showImage()
    await press(at(50, 50))
    await vi.waitFor(() => expect(card()).toBeVisible())
    await expect.poll(isStill).toBe(true)
  }
  const isAdded = (id: number) =>
    vi.waitFor(() => {
      expect(lastPoints()?.[0]?.products).toEqual([id])
      expect(
        all('[data-slot=point-card] [data-slot=sortable-item]'),
      ).toHaveLength(1)
    })
  /** All of it, and nothing over it. */
  const isSeen = (element: Element) => {
    const [box, view] = [boxOf(element), boxOf(sheet())]
    expect(box.top).toBeGreaterThanOrEqual(view.top - 1)
    expect(box.bottom).toBeLessThanOrEqual(view.bottom + 1)
    const { x, y } = middleOf(element)
    expect(element.contains(document.elementFromPoint(x, y))).toBe(true)
  }

  it.each([
    ['without a scroll', LAMP],
    ['after one', 4111],
  ])('with a finger is seen, %s', async (_, id) => {
    await openNew()
    const row = choice(id).closest('label') as HTMLElement
    if (id !== LAMP) {
      row.scrollIntoView({ block: 'nearest' })
      expect(sheet().scrollTop).toBeGreaterThan(100)
    }
    isSeen(row)
    const place = middleOf(row)
    await finger.down(place)
    await finger.up()
    await isAdded(id)
    expect(document.activeElement?.closest('[data-slot=point-card]')).toBe(
      card(),
    )
    expect(sheet().scrollTop).toBe(0)
    isSeen(get('[data-slot=point-card] [data-slot=sortable-item]'))
  })

  it.each(['{Enter}', ' '])(
    'with the key "%s" has the next one in view',
    async (key) => {
      await openNew()
      // The focus alone would already scroll it over where a notice goes.
      choice(LAMP).focus({ preventScroll: true })
      expect(sheet().scrollTop).toBe(0)
      await userEvent.keyboard(key)
      await isAdded(LAMP)
      // What was added pushes it out of view, until the sheet scrolls.
      expect(document.activeElement).toBe(choice(VASE))
      expect(sheet().scrollTop).toBeGreaterThan(0)
      isSeen(choice(VASE))
    },
  )
})

describe('with a finger', () => {
  it.each([
    ['the list', false, LOOK],
    ['the image', true, LOOK],
    ['a point', true, LOOK],
  ] as const)('has 44 px for each thing in %s', async (what, isImage, look) => {
    await setTouch(true)
    await openReady(PHONE, look)
    if (isImage) await showImage()
    if (what === 'a point') {
      point(2).click()
      await vi.waitFor(() => expect(card()).toBeVisible())
      await expect.poll(isStill).toBe(true)
    }
    const small = all('main button, main [role=tab], main label').flatMap(
      (one) => {
        if (!one.checkVisibility() || one.closest('[inert]')) return []
        const { width, height } = boxOf(one)
        const { inset, position } = getComputedStyle(one, '::before')
        const more = position === 'absolute' ? -2 * Number.parseFloat(inset) : 0
        const [across, down] = [width + more, height + more]
        return across < 44 || down < 44
          ? [`${one.ariaLabel ?? one.textContent}: ${across} × ${down}`]
          : []
      },
    )
    expect(small).toEqual([])
  })

  it('scrolls a very wide image, and makes no point', async () => {
    await setTouch(true)
    await openReady(PHONE, lookOf([], [4000, 400]))
    await showImage()
    const scroller = stage().closest('.overflow-auto') as HTMLElement
    const from = { x: 250, y: middleOf(stage()).y }
    const to = { x: 80, y: from.y }
    await dragAndDrop(finger, from, to)
    await vi.waitFor(() => expect(scroller.scrollLeft).toBeGreaterThan(50))
    expect(document.querySelector('[data-slot=new-point]')).toBeNull()
    expect(saved).not.toHaveBeenCalled()
  })
})

describe('Enter on a product of the card', () => {
  const enter = (type: 'keyDown' | 'keyUp', autoRepeat = false) =>
    send('Input.dispatchKeyEvent', {
      type,
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      autoRepeat,
      ...(type === 'keyDown' && { text: '\r' }),
    })
  const choices = () => all('[data-choice]').length
  const isEditor = () => expect(get('main h1').textContent).toBe('Edit look')

  it('adds one, and not another while it is held', async () => {
    await openReady(WIDE, LOOK)
    await press(at(25, 50))
    await vi.waitFor(() => expect(choices()).toBe(3))
    get('[data-choice]').focus()
    await enter('keyDown')
    await enter('keyDown', true)
    await enter('keyDown', true)
    await enter('keyUp')
    expect(choices()).toBe(2)
    expect(lastPoints()?.[0]?.products).toEqual([LAMP, CHAIR])
  })

  it('doesn’t open the picker after the last one, also while it is held', async () => {
    const points = [{ x: 25, y: 50, products: [LAMP, TABLE, VASE] }]
    await openReady(WIDE, lookOf(points))
    await press(at(25, 50))
    await vi.waitFor(() => expect(choices()).toBe(1))
    get('[data-choice]').focus()
    await enter('keyDown')
    expect(lastPoints()?.[0]?.products).toHaveLength(4)
    expect(document.activeElement?.textContent).toBe('Add from Centra')
    isEditor()
    await enter('keyDown', true)
    await enter('keyUp')
    isEditor()
    // Another key that is held does what it does.
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      modifiers: 8,
      autoRepeat: true,
    })
    expect(document.activeElement?.textContent).not.toBe('Add from Centra')
    await page
      .getByRole('button', { name: 'Add from Centra' })
      .element()
      .focus()
    // Its own press does open it.
    await enter('keyDown')
    await enter('keyUp')
    await vi.waitFor(() =>
      expect(get('main h1').textContent).toBe('Add to point 1'),
    )
  })
})

it('the limit is seen whole on the smallest phone', async () => {
  await openReady(SMALL, LOOK, { options: { max: '4' } })
  const text = get('[data-slot=status] > span')
  expect(text.textContent).toBe('4 of 4 products. Remove 1 to add more.')
  // As wide as it can be with three figures.
  text.textContent = '100 of 100 products. Remove 1 to add more.'
  expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
})

it('no row stops under the limit where there is little height', async () => {
  serve().code = 'centra_unreachable'
  await open(FLAT, LOOK, { options: { ...PROXY, max: '4' } })
  await vi.waitFor(() =>
    expect(get('main').textContent).toContain(STOPPED.centra),
  )
  const line = get('[id].short\\:sticky')
  expect(line.textContent).toBe('4 of 4 products. Remove 1 to add more.')
  // The third one is the first that needs a scroll.
  for (const remove of all('main [aria-label^="Remove Product"]')) {
    remove.focus()
    expect(boxOf(remove).bottom).toBeLessThanOrEqual(boxOf(line).top)
  }
})

const EMPTY: Look = { ...lookOf([]), products: [] }
const MISSING: Look = {
  ...LOOK,
  products: [...LOOK.products, { id: 3987 }],
  points: [...LOOK.points, { x: 50, y: 20, products: [3987] }],
}
type Screen = {
  size: Size
  look: Look
  options?: Record<string, string>
  code?: string
  text: string
  /** What is open. */
  shows?: 'point' | 'new' | 'image'
}
const SCREENS: Record<string, Screen> = {
  'the points view': { size: WIDE, look: MISSING, text: '1 missing' },
  'the list view': {
    size: WIDE,
    look: { ...LOOK, view: 'list' },
    text: 'Shown as a list',
  },
  'a point': { size: WIDE, look: MISSING, text: '1 missing', shows: 'point' },
  'a new point': { size: WIDE, look: LOOK, text: '1 unplaced', shows: 'new' },
  'the empty look': { size: WIDE, look: EMPTY, text: 'No products yet' },
  'an error': {
    size: WIDE,
    look: LOOK,
    code: 'centra_unreachable',
    text: STOPPED.centra,
  },
  'the limit': {
    size: WIDE,
    look: LOOK,
    options: { max: '4' },
    text: '4 of 4 products. Remove 1 to add more.',
  },
  'the limit with an error': {
    size: WIDE,
    look: LOOK,
    options: { max: '4' },
    code: 'centra_unreachable',
    text: '4 of 4 products. Remove 1 to add more.',
  },
  'the list of a phone': { size: PHONE, look: MISSING, text: '1 missing' },
  'the image of a phone': {
    size: PHONE,
    look: LOOK,
    text: '1 unplaced',
    shows: 'image',
  },
  'a point in 270 px': {
    size: SMALL,
    look: MISSING,
    text: '1 missing',
    shows: 'point',
  },
}
describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each(Object.entries(SCREENS))(
    'has no problem that axe finds in %s',
    async (_, { size, look, options, code, text, shows }) => {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      serve().code = code
      await open(size, look, { options: { ...PROXY, ...options } })
      await vi.waitFor(() => expect(get('main').textContent).toContain(text))
      if (shows && size !== WIDE) await showImage()
      if (shows === 'point') point(1).click()
      if (shows === 'new') await press(at(50, 80))
      if (shows && shows !== 'image')
        await vi.waitFor(() => expect(card()).toBeVisible())
      await expect.poll(isStill).toBe(true)
      const { violations } = await axe.run('main')
      // Short: a node has all of an image in its HTML.
      const found = violations.flatMap(({ id, nodes }) =>
        nodes.map(({ target }) => [id, ...target].join(' ')),
      )
      expect(found).toEqual([])
    },
  )
})
