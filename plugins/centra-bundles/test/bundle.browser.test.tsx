import axe from 'axe-core'
import type { Bundle } from 'sb-centra-client'
import { type AskProxy, ProxyFailure } from 'ui/lib/proxy'
import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { demoProxy } from '../src/demo/proxy'
import { isStill, openStory, type Size, setTouch } from './open-story'

// The first bundle of the demo: 5 tables, 9 chairs and 4 lamps.
const TABLES = [4200, 4201, 4202, 4203, 4204]
const CHAIRS = [4100, 4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108]
const LAMPS = [4300, 4301, 4302, 4303]
/** Not in the demo. */
const LOST = 3987
const ordered = (tables = TABLES, chairs = CHAIRS) => [
  {
    id: 501,
    sections: [
      { id: 5010, products: tables },
      { id: 5011, products: chairs },
      { id: 5012, products: LAMPS },
    ],
  },
]

const boxOf = (element: Element) => element.getBoundingClientRect()
const get = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
/** Where one pane fits, the list is there first. */
const openBundle = async (id = 501) => {
  await expect
    .poll(() => document.querySelector(`[data-bundle="${id}"]`))
    .not.toBeNull()
  get(`[data-bundle="${id}"]`).click()
}
const section = (number: number) =>
  page.getByRole('region', { name: `Section ${number}` })
const press = (name: string) =>
  page.getByRole('button', { name, exact: true }).click()

/** The products of a section, as they are seen from the top. */
const names = (number: number) =>
  [...section(number).element().querySelectorAll('li')].map(
    (one) => one.querySelector('[aria-label^="Position of"]')?.ariaLabel,
  )
const at = (number: number, index: number) => {
  const item = section(number).element().querySelectorAll('li')[index]
  if (!item) throw new Error('There is no such product')
  return item
}

/** The real mouse and the real finger, which Chrome's own tools can move. */
type Point = { x: number; y: number }
const send = (method: string, params: object) =>
  cdp().send(method as 'Input.dispatchMouseEvent', params as never)
const middleOf = (element: Element): Point => {
  const { x, y, width, height } = boxOf(element)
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
/** Whether a product slides in any of the next frames. */
const slides = async () => {
  for (let count = 0; count < 8; count++) {
    await frame()
    const isSliding = document
      .getAnimations()
      .some(
        (one) =>
          one.effect instanceof KeyframeEffect &&
          one.effect.target?.matches('[data-slot=sortable-item]') &&
          one.effect
            .getKeyframes()
            .some((key) => 'translate' in key || 'transform' in key),
      )
    if (isSliding) return true
  }
  return false
}

beforeEach(async () => {
  document.documentElement.lang = 'en'
  showTheme('modal')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(() => document.documentElement.classList.remove('dark'))

describe.each<[string, Size, boolean]>([
  ['a phone of 320 px', [270, 518], true],
  ['a phone of 402 px', [352, 612], true],
  ['a small window', [780, 612], false],
  ['a computer', [1230, 700], false],
])('on %s', (_, size, isTouch) => {
  beforeEach(() => setTouch(isTouch))
  afterEach(() => setTouch(false))

  it.each([
    ['Rows', 1],
    ['Rows', undefined],
    ['Pictures', 1],
    ['Pictures', undefined],
  ])(
    'nothing moves when the products arrive as %s, with the price list %s',
    async (view, priceList) => {
      const answer = Promise.withResolvers<void>()
      await openStory(size, {
        priceList,
        saved: ordered(),
        ask: async (path) => {
          if (path.startsWith('bundles/')) await answer.promise
          // With names of one line: others are higher, and nobody knows it before.
          return JSON.parse(
            JSON.stringify(await demoProxy(path))
              .replaceAll('Alder extendable table', 'Table')
              .replaceAll('"hiddenInMarkets"', '"_"'),
          )
        },
      })
      await openBundle()
      await press(view)
      const measure = (products: Element[]) =>
        [
          get('h2'),
          page.getByRole('button', { name: /^Reset/ }).element(),
          ...document.querySelectorAll('[data-slot=section-header]'),
          ...products,
        ]
          .slice(0, 9)
          .map((one) => {
            const { top, left, width, height } = boxOf(one)
            return [top, left, width, height].map(Math.round)
          })
      expect(
        document.querySelectorAll('[data-slot=section-header]'),
      ).toHaveLength(3)
      const shape = get('[data-slot=placeholder] > div')
      const before = measure([...shape.children])

      answer.resolve()
      await expect.element(section(1)).toBeVisible()
      const products = document.querySelectorAll('[data-slot=sortable-item]')
      // The second and the third headers are where they were too.
      expect(measure([...products].slice(0, 5))).toEqual(before)
    },
  )
})

describe('the buttons over the products', () => {
  const NAME = 'Reset to Centra’s order'
  const parts = () => {
    const reset = page.getByRole('button', { name: NAME, exact: true })
    return {
      view: boxOf(get('[data-slot=toggle-group]')),
      reset: boxOf(reset.element()),
      /** The part of its text that only a screen reader has on a phone. */
      rest: boxOf(reset.element().querySelector('span span') as Element),
      header: get('h2').parentElement?.parentElement as HTMLElement,
    }
  }
  afterEach(() => setTouch(false))

  it.each([325, 352, 390, 399])(
    'are in one line in a modal of %s px, where one says less',
    async (width) => {
      await setTouch(true)
      await openStory([width, 612], { saved: ordered() })
      await openBundle()
      // Also before the products are there.
      const { view, reset, rest, header } = parts()
      expect(reset.top).toBeLessThan(view.bottom)
      expect(reset.top + reset.height / 2).toBe(view.top + view.height / 2)
      expect(reset.height).toBeGreaterThanOrEqual(44)
      for (const one of document.querySelectorAll(
        '[data-slot=toggle-group-item]',
      )) {
        expect(boxOf(one).height).toBeGreaterThanOrEqual(44)
      }
      expect(rest.width).toBeLessThanOrEqual(1)
      expect(header.scrollWidth).toBe(header.clientWidth)
    },
  )

  it.each<[string, number, boolean]>([
    ['of 270 px, in a line of its own', 270, true],
    ['of 400 px', 400, true],
    ['of 400 px, with a mouse', 400, false],
    ['of 448 px', 448, true],
    ['of 617 px, in the line of the name', 617, true],
    ['of 780 px', 780, false],
    ['of 1230 px', 1230, false],
  ])('say all of it in a modal %s', async (_, width, isTouch) => {
    await setTouch(isTouch)
    await openStory([width, 612], { saved: ordered() })
    await openBundle()
    const { view, reset, rest, header } = parts()
    expect(rest.width).toBeGreaterThan(80)
    expect(reset.right).toBeLessThanOrEqual(width - 16)
    expect(header.scrollWidth).toBe(header.clientWidth)
    if (width === 270) expect(reset.top).toBeGreaterThanOrEqual(view.bottom)
    if (width === 400 || width === 448)
      expect(reset.top).toBeLessThan(view.bottom)
    if (width === 617) expect(header.offsetHeight).toBeLessThan(80)
  })

  it('leave more of the line to the name where both panes are seen', async () => {
    await openStory([900, 612], { saved: ordered() })
    await openBundle()
    const { view, reset } = parts()
    expect(reset.top).toBeGreaterThanOrEqual(view.bottom)
  })

  it('scroll with the hidden part of their text in a low modal', async () => {
    await setTouch(true)
    await openStory([352, 300], { saved: ordered() })
    await openBundle()
    await expect.element(section(1)).toBeVisible()
    const { header } = parts()
    const distance = () => parts().rest.top - parts().reset.top
    const before = distance()
    const pane = header.parentElement as HTMLElement
    pane.scrollTop = 40
    expect(pane.scrollTop).toBe(40)
    expect(distance()).toBe(before)
  })

  it('say all of it for a bundle that became fixed, which has no views', async () => {
    await openStory([352, 612], {
      saved: ordered(),
      ask: async (path) =>
        JSON.parse(
          JSON.stringify(await demoProxy(path)).replaceAll(
            '"flexible"',
            '"fixed"',
          ),
        ),
    })
    await openBundle()
    const reset = page.getByRole('button', { name: NAME, exact: true })
    expect(boxOf(reset.element()).width).toBeGreaterThan(150)
  })
})

describe.each([
  ['light', false, 'rgb(221, 227, 238)'],
  ['light', true, 'rgb(221, 227, 238)'],
  ['dark', false, 'rgb(255, 255, 255)'],
  ['dark', true, 'rgb(255, 255, 255)'],
])('in the %s theme, with touch %s', (theme, isTouch, border) => {
  beforeEach(() => setTouch(isTouch))
  afterEach(() => setTouch(false))

  it.each(['Rows', 'Pictures'])(
    'every number has the border of a form field, as %s',
    async (view) => {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      await openStory([1230, 700], { saved: ordered() })
      await expect.element(section(3)).toBeVisible()
      await press(view)
      await expect.poll(isStill).toBe(true)
      const numbers = document.querySelectorAll('[aria-label^="Position of"]')
      expect(numbers).toHaveLength(18)
      for (const number of numbers) {
        const { borderTopColor, borderTopWidth } = getComputedStyle(number)
        expect([borderTopColor, borderTopWidth]).toEqual([border, '1px'])
      }
    },
  )
})

it('asks for a bundle only when it is opened, where one pane fits', async () => {
  const asked: string[] = []
  await openStory([352, 612], {
    ask: (path) => {
      asked.push(path)
      return demoProxy(path)
    },
  })
  await expect
    .poll(() => document.querySelector('[data-bundle="501"]'))
    .not.toBeNull()
  await wait(100)
  const isBundle = (path: string) => path.startsWith('bundles/')
  expect(asked.filter(isBundle)).toEqual([])
  await openBundle()
  await expect.element(section(1)).toBeVisible()
  expect(asked.filter(isBundle)).toEqual(['bundles/501?'])
})

it('lines up the arrow and the dots with the name of the section on a phone', async () => {
  await setTouch(true)
  await openStory([352, 612], { saved: ordered() })
  await openBundle()
  await expect.element(section(1)).toBeVisible()
  const { left } = boxOf(get('h3'))
  const arrow = boxOf(get('[aria-label="All bundles"] svg')).left
  // The icon has room around its dots.
  const dots = boxOf(get('[data-slot=sortable-handle] circle')).left
  expect(Math.abs(arrow - left)).toBeLessThanOrEqual(2)
  expect(Math.abs(dots - left)).toBeLessThanOrEqual(2)
  await setTouch(false)
})

it('scrolls the title and the buttons away on a phone on its side', async () => {
  await setTouch(true)
  await openStory([780, 276], { saved: ordered() })
  await openBundle()
  await expect.element(section(1)).toBeVisible()
  const title = get('h2')
  expect(title.checkVisibility()).toBe(true)
  const [, second, third] = document.querySelectorAll(
    '[data-slot=sortable-item]',
  )
  const pane = title.parentElement?.parentElement?.parentElement as Element
  pane.scrollTop = pane.scrollHeight
  const last = [...document.querySelectorAll('[data-slot=sortable-item]')].at(
    -1,
  )
  expect(boxOf(pane).bottom - boxOf(last as Element).bottom).toBe(24)
  pane.scrollTop = 0
  third?.scrollIntoView({ block: 'end' })
  const top = boxOf(get('header')).bottom
  expect(boxOf(title).bottom).toBeLessThan(top)
  // The name of the section stays, and two products fit under it.
  const header = boxOf(get('[data-slot=section-header]'))
  expect(header.top).toBe(top)
  expect(boxOf(second as Element).top).toBeGreaterThanOrEqual(header.bottom - 1)
  await setTouch(false)
})

it.each<[string, Size, string | RegExp]>([
  ['the button, on a phone of 320 px', [270, 466], 'Try again'],
  ['what happened, on a phone on its side', [794, 288], /^No proxy answers/],
])('shows an error without scrolling: %s', async (_, size, text) => {
  await setTouch(true)
  await openStory(size, {
    saved: ordered(),
    ask: withBundle(() => {
      throw new ProxyFailure('down')
    }),
  })
  await openBundle()
  const seen = page.getByText(text)
  await expect.element(seen).toBeVisible()
  const { top, height } = boxOf(seen.element())
  // On its side, the first of its lines.
  const end = text === 'Try again' ? top + height : top + 20
  expect(end).toBeLessThanOrEqual(boxOf(get('footer')).top)
  await setTouch(false)
})

it('drops a product where it is taken when the bundle is scrolled', async () => {
  await openStory([700, 420], { saved: ordered() })
  await openBundle()
  await expect
    .poll(() => document.querySelector('li [aria-describedby]'))
    .not.toBeNull()
  // Low enough for all of the pane to scroll, with its title.
  const pane = get('h2').parentElement?.parentElement?.parentElement as Element
  pane.scrollTop = 30
  // The browser chooses then which product it keeps in place.
  await frame()
  await frame()
  const [first, second, ...rest] = names(1)
  const [from, to] = [at(1, 1), at(1, 0)].map((one) =>
    middleOf(one.querySelector('button') as Element),
  ) as [Point, Point]
  await mouse.down(from)
  await slide(mouse, from, to)
  // Long enough for it to go back, if the products moved under the pointer.
  for (let count = 0; count < 20; count++) {
    await frame()
    expect(pane.scrollTop).toBe(30)
  }
  await mouse.up(to)
  await expect.poll(() => names(1)).toEqual([second, first, ...rest])
})

describe('moving a product', () => {
  /** One frame after the list, the drag library adds what a screen reader hears. */
  const ready = () =>
    expect
      .poll(() => at(1, 0).querySelector('[aria-describedby]'))
      .not.toBeNull()

  beforeEach(async () => {
    await openStory([1230, 900], { saved: ordered() })
    await ready()
  })
  // What a failed test leaves in the air.
  afterEach(() => userEvent.keyboard('{Escape}'))

  it('ends inside its section, however far it is taken', async () => {
    const chairs = names(2)
    const [first, ...rest] = names(1)
    const from = middleOf(at(1, 0).querySelector('button') as Element)
    const to = middleOf(at(2, 2))
    await mouse.down(from)
    await slide(mouse, from, to)
    await mouse.up(to)
    await expect.poll(() => names(1)).toEqual([...rest, first])
    expect(names(2)).toEqual(chairs)
  })

  it('is done with the keyboard, and a screen reader hears where it is', async () => {
    const [first, second, ...rest] = names(1)
    const handle = at(1, 0).querySelector('button') as HTMLElement
    handle.focus()
    await userEvent.keyboard(' ')
    await expect
      .element(page.getByText(/Alder extendable table, Oat picked up/))
      .toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    await expect
      .element(page.getByText('Now position 2 of 5.'))
      .toBeInTheDocument()
    await userEvent.keyboard(' ')
    await expect.poll(() => names(1)).toEqual([second, first, ...rest])
    await expect.element(handle).toHaveFocus()
    expect(handle.ariaLabel).toMatch(/Oat, position 2 of 5$/)
  })

  it('slides the products when one is written, reset or undone', async () => {
    const [first, second, third, ...rest] = names(1)
    await page
      .getByRole('textbox', { name: 'Position of Alder extendable table, Oat' })
      .fill('3')
    // Without the page's keyboard, which only answers after the first frames.
    at(1, 0).querySelector('form')?.requestSubmit()
    expect(await slides()).toBe(true)
    expect(names(1)).toEqual([second, third, first, ...rest])
    await wait(400)

    get('[data-slot=toggle-group] + button').click()
    expect(await slides()).toBe(true)
    expect(names(1)).toEqual([first, second, third, ...rest])
    await wait(400)

    get('[data-sonner-toast] button').click()
    expect(await slides()).toBe(true)
    expect(names(1)).toEqual([second, third, first, ...rest])
  })

  it('slides nothing when the view or the bundle changes', async () => {
    // Also when a product was on its way.
    await page
      .getByRole('textbox', { name: 'Position of Alder extendable table, Oat' })
      .fill('3')
    at(1, 0).querySelector('form')?.requestSubmit()
    expect(await slides()).toBe(true)
    get('[data-slot=toggle-group] [aria-pressed=false]').click()
    expect(await slides()).toBe(false)
    expect(document.querySelector('[data-slot=product-card]')).not.toBeNull()
    get('[data-slot=toggle-group] [aria-pressed=false]').click()
    expect(await slides()).toBe(false)
    get('[data-bundle="502"]').click()
    expect(await slides()).toBe(false)
  })

  it('takes a picture to any side', async () => {
    await press('Pictures')
    await ready()
    const [first, second, third, ...rest] = names(1)
    const from = middleOf(at(1, 0))
    const to = middleOf(at(1, 2))
    const card = at(1, 0).querySelector('button') as HTMLElement
    expect(getComputedStyle(card).cursor).toBe('grab')
    await mouse.down(from)
    await slide(mouse, from, to)
    expect(getComputedStyle(card).cursor).toBe('grabbing')
    await mouse.up(to)
    await expect.poll(() => names(1)).toEqual([second, third, first, ...rest])
  })
})

describe('with a finger on a phone', () => {
  beforeEach(async () => {
    await setTouch(true)
    await openStory([352, 612], { saved: ordered() })
    await openBundle()
    await expect.element(section(1)).toBeVisible()
    await press('Pictures')
  })
  afterEach(() => setTouch(false))

  it('a picture that is held is dragged, and one that isn’t scrolls', async () => {
    const [first, second, ...rest] = names(1)
    const list = section(1).element().parentElement as HTMLElement
    let from = middleOf(at(1, 0))
    await finger.down(from)
    await slide(finger, from, { x: from.x, y: from.y - 120 })
    await finger.up()
    await wait(300)
    expect(list.scrollTop).toBeGreaterThan(50)
    expect(names(1)).toEqual([first, second, ...rest])

    list.scrollTop = 0
    await wait(100)
    from = middleOf(at(1, 0))
    const to = middleOf(at(1, 1))
    await finger.down(from)
    await wait(350)
    await slide(finger, from, to)
    await finger.up()
    await expect.poll(() => names(1)).toEqual([second, first, ...rest])
  })
})

it('gives the focus to the product that takes the place of a removed one', async () => {
  await openStory([1230, 700], {
    saved: ordered([LOST, ...TABLES]),
  })
  await expect.element(section(1)).toBeVisible()
  const next = at(1, 1).querySelector('button')
  const remove = page.getByRole('button', { name: `Remove Product ${LOST}` })
  ;(remove.element() as HTMLElement).focus()
  await userEvent.keyboard('{Enter}')
  await expect.element(next).toHaveFocus()
  expect(at(1, 0).contains(next)).toBe(true)
})

/** The proxy of the demo, with another answer for one bundle. */
const withBundle =
  (change: (bundle: Bundle) => unknown): AskProxy =>
  async (path) => {
    const answer = await demoProxy(path)
    return path.startsWith('bundles/') ? change(answer as Bundle) : answer
  }
const MARKED = ordered([LOST, ...TABLES.slice(0, 3)])

describe.each<[string, Size]>([
  ['320 px', [270, 518]],
  ['402 px', [352, 612]],
])('on a phone of %s', (_, size) => {
  beforeEach(() => setTouch(true))
  afterEach(() => setTouch(false))

  it.each(['Rows', 'Pictures'])(
    'everything can be touched and nothing is cut, as %s',
    async (view) => {
      await openStory(size, {
        priceList: 1,
        saved: MARKED,
        ask: withBundle((bundle) =>
          JSON.parse(
            JSON.stringify(bundle).replaceAll(
              'Alder dining chair',
              'Wohnzimmereinrichtungsgegenständeversicherung',
            ),
          ),
        ),
      })
      await openBundle()
      await press(view)
      await expect.element(section(1)).toBeVisible()
      const pane = section(1).element().parentElement?.parentElement
      const parts = [...(pane?.querySelectorAll('button, input') ?? [])]
      expect(parts.length).toBeGreaterThan(35)
      for (const part of parts) {
        const { width, height, right } = boxOf(part)
        const name = part.ariaLabel ?? part.textContent ?? ''
        expect(width, name).toBeGreaterThanOrEqual(44)
        expect(height, name).toBeGreaterThanOrEqual(44)
        expect(right, name).toBeLessThanOrEqual(size[0])
      }
      const list = section(1).element().parentElement as HTMLElement
      expect(list.scrollWidth).toBe(list.clientWidth)
      for (const text of list.querySelectorAll('[class*=line-clamp]')) {
        expect(text.scrollWidth).toBe(text.clientWidth)
      }
      // Safari zooms into a field with a smaller text, and doesn't zoom out.
      const field = getComputedStyle(at(1, 0).querySelector('input') as Element)
      expect(field.fontSize).toBe('16px')
    },
  )
})

it.each(['Rows', 'Pictures'])(
  'cuts neither long details nor why a product is missing, as %s',
  async (view) => {
    // The narrowest pictures: two in each line.
    await openStory([view === 'Rows' ? 270 : 308, 612], {
      saved: MARKED,
      ask: withBundle((bundle) =>
        JSON.parse(
          JSON.stringify(bundle).replaceAll(
            '"Oat"',
            `"${'Oat and '.repeat(40)}"`,
          ),
        ),
      ),
    })
    await openBundle()
    await press(view)
    await expect.element(section(1)).toBeVisible()
    // The space that a reader can ask for between letters (WCAG 1.4.12).
    const list = section(1).element() as HTMLElement
    list.style.letterSpacing = '0.12em'
    const [reason, details] = [at(1, 0), at(1, 1)].map((product) =>
      [...product.querySelectorAll('.text-pretty')].at(0),
    ) as [Element, Element]
    expect(reason.textContent).toMatch(/^It may be/)
    expect(details.textContent).toMatch(/^Oat and/)
    for (const text of [reason, details]) {
      expect(boxOf(text).height).toBeGreaterThan(48)
      expect(text.scrollHeight).toBe(text.clientHeight)
    }
  },
)

it('shows the whole outline of a number, over the picture next to it', async () => {
  await setTouch(true)
  await openStory([270, 518], { saved: ordered() })
  await openBundle()
  await expect.element(section(1)).toBeVisible()
  const number = at(1, 0).querySelector('input') as HTMLElement
  const other = at(1, 1).querySelector('input') as HTMLElement
  number.focus()
  const { zIndex, position } = getComputedStyle(number)
  expect([zIndex, position]).toEqual(['1', 'relative'])
  expect(getComputedStyle(other).zIndex).toBe('auto')
  // And still goes under the name of the section.
  const list = section(1).element().parentElement as HTMLElement
  list.scrollTop = boxOf(number).top - boxOf(list).top
  const header = middleOf(get('[data-slot=section-header]'))
  const over = document.elementFromPoint(middleOf(number).x, header.y)
  expect(over?.closest('[data-slot=section-header]')).not.toBeNull()
  await setTouch(false)
})

it.each<[string, number]>([
  ['Rows', 500],
  ['Pictures', 500],
  ['Rows', 400],
])(
  'what gets the focus is never under the name of its section, as %s in %s px',
  async (view, height) => {
    await openStory([1230, height], { saved: ordered() })
    await expect.element(section(3)).toBeVisible()
    await press(view)
    at(3, 3).querySelector('button')?.focus()
    for (let count = 0; count < 24; count++) {
      await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
      const focused = document.activeElement as Element
      const header = focused
        .closest('section')
        ?.querySelector('[data-slot=section-header]')
      if (!header) throw new Error('The focus is in no section')
      // With the 4 px that its outline takes.
      const room = boxOf(focused).top - boxOf(header).bottom
      expect(room).toBeGreaterThanOrEqual(4)
    }
  },
)

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each<[string, string, AskProxy, string | RegExp]>([
    ['rows', 'Rows', demoProxy, 'Missing in Centra'],
    ['pictures', 'Pictures', demoProxy, 'Missing in Centra'],
    [
      'products that are loading',
      'Rows',
      (path) =>
        path.startsWith('bundles/') ? new Promise(() => {}) : demoProxy(path),
      'Dining room for six',
    ],
    [
      'a bundle that can’t be loaded',
      'Rows',
      withBundle(() => {
        throw new ProxyFailure('down')
      }),
      'The bundle can’t be loaded',
    ],
    [
      'a bundle without products',
      'Rows',
      withBundle((bundle) => ({ ...bundle, sections: [] })),
      'This bundle has no products yet',
    ],
  ])('has no problem that axe finds in %s', async (what, view, ask, text) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    await openStory([1230, 700], { ask, saved: MARKED, priceList: 1 })
    await expect.element(page.getByText(text).last()).toBeVisible()
    await press(view)
    if (what !== 'products that are loading') {
      await expect.poll(isStill).toBe(true)
    }
    await wait(200)
    const { violations } = await axe.run('main')
    expect(violations).toEqual([])
  })
})
