import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { demoProxy } from '../src/demo/proxy'
import { openStory, type Size, setTouch } from './open-story'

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
  third?.scrollIntoView({ block: 'end' })
  const top = boxOf(get('header')).bottom
  expect(boxOf(title).bottom).toBeLessThan(top)
  // The name of the section stays, and two products fit under it.
  const header = boxOf(get('[data-slot=section-header]'))
  expect(header.top).toBe(top)
  expect(boxOf(second as Element).top).toBeGreaterThanOrEqual(header.bottom - 1)
  await setTouch(false)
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
    await mouse.down(from)
    await slide(mouse, from, to)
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
