// The React examples of the README, as a shopper uses them.
import axe from 'axe-core'
import type { CSSProperties } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { readLook } from '../store/look'
import { LookList } from '../store/look-list'
import { LookPoints } from '../store/look-points'

const drawing = (width: number, height: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path fill="#d8d2c4" d="M0 0h${width}v${height}H0z"/></svg>`,
  )}`

const product = (id: number, name: string) => ({
  id,
  name,
  uri: name.toLowerCase(),
})
const PRODUCTS = [
  product(103, 'Vase'),
  product(102, 'Table'),
  product(101, 'Chair'),
]
/** 999 is missing, and 103 is unplaced. */
const SAVED = {
  format: 1,
  view: 'points',
  image: { id: 9, filename: drawing(1200, 800) },
  products: [{ id: 101 }, { id: 999 }, { id: 102 }, { id: 103 }],
  points: [
    { x: 25, y: 60, products: [102, 999, 101] },
    { x: 50, y: 50, products: [999] },
    { x: 70, y: 40, products: [101] },
  ],
}

type Changes = {
  saved?: object
  products?: typeof PRODUCTS
  /** What the store has around the look. */
  style?: CSSProperties
}
/** Doesn't wait for the image. */
const draw = async (
  View: typeof LookList | typeof LookPoints,
  { saved = SAVED, products = PRODUCTS, style }: Changes = {},
) => {
  const look = readLook(saved, products)
  if (!look) throw new Error('There is no look')
  const { container } = await render(
    <main>
      <h1>A story</h1>
      <div style={style}>
        <View
          look={look}
          alt="A dining room"
        />
      </div>
      <a href="#after">After the look</a>
    </main>,
  )
  return container
}

const show = async (...args: Parameters<typeof draw>) => {
  const container = await draw(...args)
  await container.querySelector('img')?.decode()
  return container
}

const button = (name: string) => page.getByRole('button', { name, exact: true })
const links = () => page.getByRole('link').elements().map(nameOf)
const nameOf = (element: Element) => element.textContent
const isOpen = () => document.querySelector(':popover-open') !== null

const problems = async (container: Element) =>
  (await axe.run(container)).violations

const touchScreen = (enabled: boolean) =>
  cdp().send(
    'Emulation.setTouchEmulationEnabled' as 'Input.dispatchMouseEvent',
    { enabled, maxTouchPoints: 1 } as never,
  )

type AXNode = {
  role?: { value: string }
  name?: { value: string }
  properties?: { name: string; value: { value: unknown } }[]
}

type Frame = { frame: { id: string; url: string }; childFrames?: Frame[] }

/** What the browser tells a screen reader. The tests are in a frame of the page. */
const readTree = async () => {
  const send = (method: string, params: object = {}): Promise<unknown> =>
    cdp().send(method as never, params as never)
  const { frameTree } = (await send('Page.getFrameTree')) as {
    frameTree: Frame
  }
  const all = (one: Frame): Frame[] => [
    one,
    ...(one.childFrames ?? []).flatMap(all),
  ]
  const frame = all(frameTree).find((one) => one.frame.url === location.href)
  const { nodes } = (await send('Accessibility.getFullAXTree', {
    frameId: frame?.frame.id,
  })) as { nodes: AXNode[] }
  return nodes
}

beforeEach(async () => {
  document.documentElement.lang = 'en'
  document.title = 'A store'
  await page.viewport(390, 700)
})

const LIST = 'Shop the look'
const FIRST = '1: Table, Chair'
const SECOND = '2: Chair'

describe('the list', () => {
  it('has a button that opens every product that Centra has, in the order of the list', async () => {
    const container = await show(LookList)
    expect(links()).toEqual(['After the look'])
    await expect.element(button(LIST)).toHaveAttribute('type', 'button')
    await button(LIST).click()
    expect(links()).toEqual(['Chair', 'Table', 'Vase', 'After the look'])
    const list = page.getByRole('list', { name: LIST })
    await expect.element(list).toBeVisible()
    expect(await problems(container)).toEqual([])
  })

  it('has no button without products', async () => {
    await show(LookList, { products: [] })
    await expect
      .element(page.getByRole('img', { name: 'A dining room' }))
      .toBeVisible()
    expect(page.getByRole('button').elements()).toEqual([])
  })
})

describe('the points', () => {
  it('open their own products, one at a time, without the unplaced and the missing ones', async () => {
    const container = await show(LookPoints)
    const names = page.getByRole('button').elements()
    expect(names.map((one) => one.getAttribute('aria-label'))).toEqual([
      FIRST,
      SECOND,
    ])
    expect(await problems(container)).toEqual([])
    await button(FIRST).click()
    expect(links()).toEqual(['Table', 'Chair', 'After the look'])
    expect(await problems(container)).toEqual([])
    await userEvent.keyboard('{Escape}')
    await button(SECOND).click()
    expect(links()).toEqual(['Chair', 'After the look'])
  })

  it('stay in their places when the image changes its size', async () => {
    await show(LookPoints)
    const image = page.getByRole('img').element()
    for (const width of [390, 1200, 320]) {
      await page.viewport(width, 700)
      const box = image.getBoundingClientRect()
      expect(box.width / box.height).toBeCloseTo(1.5, 1)
      const placeOf = (name: string) => {
        const { x, y, width, height } = button(name)
          .element()
          .getBoundingClientRect()
        return [
          ((x + width / 2 - box.x) / box.width) * 100,
          ((y + height / 2 - box.y) / box.height) * 100,
        ]
      }
      const [x, y] = placeOf(FIRST)
      expect(x).toBeCloseTo(25, 0)
      expect(y).toBeCloseTo(60, 0)
      const [otherX, otherY] = placeOf(SECOND)
      expect(otherX).toBeCloseTo(70, 0)
      expect(otherY).toBeCloseTo(40, 0)
    }
  })

  it('are whole at the edges of the image', async () => {
    const corners = [
      { x: 0, y: 0, products: [101] },
      { x: 100, y: 100, products: [101] },
    ]
    await show(LookPoints, { saved: { ...SAVED, points: corners } })
    const image = page.getByRole('img').element().getBoundingClientRect()
    const first = button('1: Chair').element().getBoundingClientRect()
    const last = button('2: Chair').element().getBoundingClientRect()
    expect(first.left).toBeCloseTo(image.left, 0)
    expect(first.top).toBeCloseTo(image.top, 0)
    expect(last.right).toBeCloseTo(image.right, 0)
    expect(last.bottom).toBeCloseTo(image.bottom, 0)
  })
})

describe.each([
  ['the list', LookList, LIST, ['Chair', 'Table', 'Vase']],
  ['the points', LookPoints, FIRST, ['Table', 'Chair']],
] as const)('%s', (_, View, name, products) => {
  it.each([
    ['grid', { display: 'grid' }],
    ['row', { display: 'flex' }],
  ])('stay on the image in a %s that is higher', async (_, style) => {
    await show(View, { style: { ...style, height: 900 } })
    const image = page.getByRole('img').element().getBoundingClientRect()
    expect(image.height).toBeLessThan(400)
    const box = button(name).element().getBoundingClientRect()
    const isPoint = View === LookPoints
    // Table is at 60% of the height, and the button of the list 8 px from the end.
    expect(isPoint ? box.top + box.height / 2 : box.bottom + 8).toBeCloseTo(
      image.top + image.height * (isPoint ? 0.6 : 1),
      0,
    )
  })

  it('keep the place of the image while it loads', async () => {
    const send = (method: string, params: object = {}) =>
      cdp().send(method as never, params as never)
    // The browser holds the request, so the image never arrives.
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/f/1001/*' }] })
    try {
      const filename = `${location.origin}/f/1001/1200x800/abc/table.jpg`
      await draw(View, { saved: { ...SAVED, image: { id: 9, filename } } })
      const image = page.getByRole('img').element() as HTMLImageElement
      expect(image.complete).toBe(false)
      const { width, height } = image.getBoundingClientRect()
      expect(width).toBeGreaterThan(300)
      expect(width / height).toBeCloseTo(1.5, 1)
    } finally {
      await send('Fetch.disable')
    }
  })

  it('work with the keyboard', async () => {
    await show(View)
    await userEvent.tab()
    await expect.element(button(name)).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(isOpen()).toBe(true)
    for (const product of products) {
      await userEvent.tab()
      await expect
        .element(page.getByRole('link', { name: product }))
        .toHaveFocus()
    }
    await userEvent.tab()
    await expect.element(button('Close')).toHaveFocus()
    // Each way to close it goes back to its button.
    await userEvent.keyboard('{Enter}')
    expect(isOpen()).toBe(false)
    await expect.element(button(name)).toHaveFocus()
    await userEvent.keyboard(' ')
    expect(isOpen()).toBe(true)
    await userEvent.tab()
    await userEvent.keyboard('{Escape}')
    expect(isOpen()).toBe(false)
    await expect.element(button(name)).toHaveFocus()
  })

  it('tell a screen reader whether they are open', async () => {
    await show(View)
    const states = async () => {
      const nodes = await readTree()
      return nodes
        .filter(
          (one) => one.role?.value === 'button' && one.name?.value === name,
        )
        .map(
          ({ properties = [] }) =>
            properties.find((one) => one.name === 'expanded')?.value.value,
        )
    }
    expect(await states()).toEqual([false])
    await button(name).click()
    expect(await states()).toEqual([true])
  })

  describe('with a finger', () => {
    beforeEach(() => touchScreen(true))
    afterEach(() => touchScreen(false))

    it('open with a tap, and what is touched is at least 44 px', async () => {
      await show(View)
      expect(matchMedia('(hover: hover)').matches).toBe(false)
      for (const one of page.getByRole('button').elements()) {
        const { width, height } = one.getBoundingClientRect()
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(43.98)
      }
      await button(name).click()
      const touched = document.querySelectorAll(
        ':popover-open a, :popover-open button',
      )
      expect(touched).toHaveLength(products.length + 1)
      for (const one of touched) {
        const { width, height } = one.getBoundingClientRect()
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(43.98)
      }
      await button('Close').click()
      expect(isOpen()).toBe(false)
    })
  })

  it('fit in a phone with many products, which can be scrolled', async () => {
    const many = Array.from({ length: 40 }, (_, at) =>
      product(at + 1, `P${at}`),
    )
    const ids = many.map(({ id }) => id)
    const saved = {
      ...SAVED,
      products: many,
      points: [{ x: 50, y: 50, products: ids }],
    }
    await show(View, { saved, products: many })
    await page.getByRole('button').click()
    const box = document.querySelector(':popover-open')
    if (!box) throw new Error('Nothing is open')
    const { top, bottom } = box.getBoundingClientRect()
    expect(top).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThanOrEqual(700)
    expect(box.scrollHeight).toBeGreaterThan(box.clientHeight)
  })
})
