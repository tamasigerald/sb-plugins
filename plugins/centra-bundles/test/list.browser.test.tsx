import axe from 'axe-core'
import type { Page, Product } from 'sb-centra-client'
import { type AskProxy, ProxyFailure, type ProxyProblem } from 'ui/lib/proxy'
import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { demoProxy } from '../src/demo/proxy'
import { PROXY_PROBLEMS } from '../src/proxy'
import type { BundleOrder } from '../src/saved-orders'
import { isStill, openStory, type Size, setTouch } from './open-story'

/** Two that are missing, and the ones with most lines in their row. */
const ORDERS = [612, 613, 501, 504, 507].map((id) => ({ id, sections: [] }))

/** The demo's proxy, with other products from the moment that a test says. */
const changing = (change = (products: Product[]) => products) => {
  let held = Promise.resolve()
  const store = {
    change,
    /**
     * Keeps the answers back until the test calls what this gives. Without it,
     * a slow computer never shows what is there before the fresh data.
     */
    hold: () => {
      const { promise, resolve } = Promise.withResolvers<void>()
      held = promise
      return resolve
    },
    ask: async (path: string) => {
      await held
      const answer = (await demoProxy(path)) as Page<Product>
      return { ...answer, items: store.change(answer.items) }
    },
  }
  return store
}
const without = (id: number) => (products: Product[]) =>
  products.filter((product) => product.id !== id)
const each = (change: Partial<Product>) =>
  changing((products) => products.map((one) => ({ ...one, ...change }))).ask

const open = (size: Size, ask?: AskProxy, saved: BundleOrder[] = ORDERS) =>
  openStory(size, { ask, saved })
const loaded = () =>
  expect.element(page.getByRole('list', { name: 'Bundles' })).toBeVisible()

const boxOf = (element: Element) => element.getBoundingClientRect()
const get = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
const rowOf = (id: number) => get(`[data-bundle="${id}"]`)
/** Chrome keeps the place of a list that is hidden, and a browser can lose it. */
const forgetScroll = (list: HTMLElement) => {
  const pane = get('[data-slot=list-pane]')
  expect(pane.checkVisibility()).toBe(false)
  pane.style.display = 'flex'
  list.scrollTop = 0
  pane.style.display = ''
}
const freshButton = () => page.getByRole('button', { name: /^Get fresh data/ })
const isRefreshed = () =>
  expect.element(freshButton()).toHaveAttribute('aria-busy', 'false')
/** The part of the pane that scrolls. */
const scroller = () => {
  const pane = get('[data-slot=list-pane]')
  const found = [pane, ...pane.querySelectorAll('div')].find(
    (one) => getComputedStyle(one).overflowY === 'auto',
  )
  if (!found) throw new Error('Nothing scrolls')
  return found
}

beforeEach(async () => {
  document.documentElement.lang = 'en'
  await setTouch(true)
  showTheme('modal')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  await setTouch(false)
})

describe('a phone on its side', () => {
  // An iPhone of 956 × 440 leaves 175 px between the title and the version.
  const SIDE: Size = [780, 276]

  it.each<[string, AskProxy]>([
    ['the demo’s bundles', demoProxy],
    [
      'bundles that aren’t sold in 12 markets',
      each({
        hiddenInMarkets: Array.from({ length: 12 }, (_, index) => ({
          id: index,
          name: `Invented market ${index}`,
        })),
      }),
    ],
    [
      'fixed bundles with a long name and hidden markets',
      each({
        bundleType: 'fixed',
        name: 'An invented bundle with a name that takes two lines of its row',
        hiddenInMarkets: [
          { id: 1, name: 'Invented market 1' },
          { id: 2, name: 'Invented market 2' },
        ],
      }),
    ],
  ])(
    'scrolls the search and the filters away, and then any two fit, with %s',
    async (_, ask) => {
      await open(SIDE, ask)
      await loaded()
      const list = scroller()
      expect(list.clientHeight).toBe(175)
      expect(boxOf(get('[data-slot=search]')).top).toBeGreaterThan(56)
      // Both panes are there.
      expect(
        page.getByRole('heading', { level: 2 }).element().checkVisibility(),
      ).toBe(true)

      const rows = [...list.querySelectorAll('li')]
      expect(rows).toHaveLength(25)
      for (const [index, row] of rows.slice(0, -1).entries()) {
        row.scrollIntoView()
        const view = boxOf(list)
        expect(boxOf(get('search')).bottom).toBeLessThanOrEqual(view.top)
        const next = rows[index + 1] as Element
        for (const one of [row, next]) {
          expect(boxOf(one).top).toBeGreaterThanOrEqual(view.top - 0.5)
          expect(boxOf(one).bottom, one.textContent ?? '').toBeLessThanOrEqual(
            view.bottom,
          )
        }
      }
    },
  )
})

it.each([
  [239, false],
  [240, true],
])('in a modal %i px high, shows the version: %s', async (height, isShown) => {
  await open([700, height])
  await loaded()
  expect(get('[data-slot=version-line]').checkVisibility()).toBe(isShown)
})

describe.each<[string, Size]>([
  ['tall', [352, 612]],
  ['low', [352, 400]],
])('where one pane fits and it is %s', (_, size) => {
  it('goes back to the same place in the list', async () => {
    await open(size)
    await loaded()
    // A screen reader would say that one of them is open.
    expect(document.querySelector('[aria-current]')).toBeNull()
    const list = scroller()
    list.scrollTop = 700
    const row = rowOf(516)
    const { top } = boxOf(row)
    row.click()
    await expect
      .element(page.getByRole('heading', { name: 'Window sill' }))
      .toHaveFocus()
    forgetScroll(list)

    await page.getByRole('button', { name: 'All bundles' }).click()
    expect(row).toHaveFocus()
    expect(list.scrollTop).toBe(700)
    expect(boxOf(row).top).toBe(top)
  })

  it('goes back to the list when the order of a missing bundle is removed', async () => {
    await open(size)
    await loaded()
    rowOf(612).click()
    await page
      .getByRole('button', { name: 'Remove order', exact: true })
      .click()
    expect(rowOf(613)).toHaveFocus()
    expect(rowOf(613).checkVisibility()).toBe(true)
  })

  it('gives the focus to the bundle before when the last one is removed', async () => {
    await open(size)
    await loaded()
    await page.getByRole('searchbox').fill('bundle 61')
    await expect.element(page.getByText('2 bundles')).toBeVisible()
    rowOf(613).click()
    await page
      .getByRole('button', { name: 'Remove order', exact: true })
      .click()
    expect(rowOf(612)).toHaveFocus()
  })

  it('goes back to the same place when fresh data no longer has the open bundle', async () => {
    const store = changing()
    await open(size, store.ask)
    await loaded()
    const list = scroller()
    rowOf(516).scrollIntoView()
    const { scrollTop } = list
    expect(scrollTop).toBeGreaterThan(300)
    const next = rowOf(516).closest('li')?.nextElementSibling
    const nextId = next?.querySelector<HTMLElement>('button')?.dataset.bundle
    store.change = without(516)
    const answer = store.hold()
    // The button scrolls away where it is low, so the page doesn't press it.
    get('[aria-label^="Get fresh data"]').click()
    rowOf(516).click()
    await expect
      .element(page.getByRole('heading', { name: 'Window sill' }))
      .toHaveFocus()
    forgetScroll(list)
    answer()
    await expect.poll(() => list.checkVisibility()).toBe(true)
    expect(list.scrollTop).toBe(scrollTop)
    expect(document.activeElement).toBe(rowOf(Number(nextId)))

    // It is back, and nobody opened it.
    store.change = (products) => products
    await isRefreshed()
    get('[aria-label^="Get fresh data"]').click()
    await expect
      .poll(() => document.querySelector('[data-bundle="516"]'))
      .not.toBeNull()
    expect(list.checkVisibility()).toBe(true)
    expect(get('h2').checkVisibility()).toBe(false)
  })

  it('goes from the title to the way back with Shift and Tab', async () => {
    await open(size)
    await loaded()
    rowOf(501).click()
    await expect.element(page.getByRole('heading', { level: 2 })).toHaveFocus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expect
      .element(page.getByRole('button', { name: 'All bundles' }))
      .toHaveFocus()
  })

  it('gives the focus to the search when no other bundle matches', async () => {
    await open(size)
    await loaded()
    await page.getByRole('searchbox').fill('612')
    await expect
      .element(page.getByText('1 bundle', { exact: true }))
      .toBeVisible()
    rowOf(612).click()
    await page
      .getByRole('button', { name: 'Remove order', exact: true })
      .click()
    await expect.element(page.getByText('No bundle matches')).toBeVisible()
    await expect.element(page.getByRole('searchbox')).toHaveFocus()
  })
})

it('has a bundle open once there is room for both panes', async () => {
  await open([767, 612])
  await loaded()
  expect(document.querySelector('[aria-current]')).toBeNull()
  await page.viewport(768, 612)
  await expect.poll(() => rowOf(501).ariaCurrent).toBe('true')
  expect(get('h2').checkVisibility()).toBe(true)
})

describe('next to the list, with fresh data', () => {
  const NEWEST = 'The newest one'
  const withNewest = (products: Product[]) => [
    { ...(products[0] as Product), id: 900, name: NEWEST },
    ...products,
  ]
  const heading = () => page.getByRole('heading', { level: 2 })

  it('the first bundle stays open until it is gone', async () => {
    const store = changing()
    await open([1230, 700], store.ask, [])
    await expect.element(heading()).toHaveTextContent('Dining room for six')

    store.change = withNewest
    await freshButton().click()
    await expect.element(page.getByText(NEWEST)).toBeVisible()
    await expect.element(heading()).toHaveTextContent('Dining room for six')

    store.change = (products) => without(501)(withNewest(products))
    await isRefreshed()
    await freshButton().click()
    await expect.element(heading()).toHaveTextContent(NEWEST)
  })

  it('the next open bundle has the focus only when the one before had it', async () => {
    const store = changing()
    await open([1230, 700], store.ask)
    await loaded()
    store.change = without(502)
    const answer = store.hold()
    await freshButton().click()
    rowOf(502).click()
    await expect.element(heading()).toHaveTextContent('Breakfast for two')
    answer()
    await expect.element(heading()).toHaveTextContent('Dining room for six')
    await expect.element(heading()).toHaveFocus()

    await isRefreshed()
    rowOf(503).click()
    store.change = without(503)
    await freshButton().click()
    await expect.element(heading()).toHaveTextContent('Dining room for six')
    await expect.element(freshButton()).toHaveFocus()
  })
})

/** Nothing has the focus, as after a press on an empty place. */
const blur = () => (document.activeElement as HTMLElement).blur()

it('the default bundle doesn’t take the focus when the bundles arrive', async () => {
  const answer = Promise.withResolvers<void>()
  await open([1230, 700], async (path) => {
    await answer.promise
    return demoProxy(path)
  })
  await expect.element(page.getByText('Getting the bundles…')).toBeVisible()
  blur()
  answer.resolve()
  await loaded()
  expect(get('h2').checkVisibility()).toBe(true)
  expect(document.activeElement).toBe(document.body)
})

describe('when fresh data no longer has the default bundle', () => {
  const only612 = ORDERS.slice(0, 1)

  it('the one that takes its place has the focus', async () => {
    const store = changing()
    await open([1230, 700], store.ask, only612)
    await loaded()
    const title = page.getByRole('heading', { level: 2 })
    rowOf(612).click()
    store.change = without(501)
    const answer = store.hold()
    await freshButton().click()
    await page
      .getByRole('button', { name: 'Remove order', exact: true })
      .click()
    await expect.element(title).toHaveTextContent('Dining room for six')
    await expect.element(title).toHaveFocus()
    answer()
    await isRefreshed()
    await expect.element(title).toHaveTextContent('Breakfast for two')
    await expect.element(title).toHaveFocus()

    // It is back, and nobody opened it.
    store.change = (products) => products
    await freshButton().click()
    await expect
      .poll(() => document.querySelector('[data-bundle="501"]'))
      .not.toBeNull()
    await expect.element(title).toHaveTextContent('Breakfast for two')
  })

  it.each<[string, Size, number | undefined]>([
    ['where only the list is seen', [352, 612], undefined],
    ['when another one is open', [1230, 700], 502],
  ])('nothing takes the focus %s', async (_, size, id) => {
    const store = changing()
    await open(size, store.ask, [])
    await loaded()
    if (id) rowOf(id).click()
    store.change = without(501)
    const answer = store.hold()
    await freshButton().click()
    blur()
    answer()
    await expect
      .poll(() => document.querySelector('[data-bundle="501"]'))
      .toBeNull()
    await isRefreshed()
    expect(document.activeElement).toBe(document.body)
  })
})

it('stays where it is when an order is removed next to it', async () => {
  await open([1230, 500])
  await loaded()
  rowOf(612).click()
  scroller().scrollTop = 600
  const { top } = boxOf(rowOf(516))
  await page.getByRole('button', { name: 'Remove order', exact: true }).click()
  expect(document.querySelector('[data-bundle="612"]')).toBeNull()
  await expect.poll(() => boxOf(rowOf(516)).top).toBe(top)
})

it('shows which bundle is open by the background of its row', async () => {
  await open([1230, 700])
  await loaded()
  const colour = (row: Element | null) =>
    row && getComputedStyle(row).backgroundColor
  const [closed] = document.querySelectorAll(
    '[data-bundle]:not([aria-current])',
  )
  expect(colour(closed ?? null)).toBe('rgba(0, 0, 0, 0)')
  expect(colour(get('[aria-current]'))).not.toBe('rgba(0, 0, 0, 0)')
})

it('fades the background of a row when it is pressed', async () => {
  await open([1230, 700])
  await loaded()
  for (const id of [612, 501]) {
    const { transitionProperty, transitionDuration } = getComputedStyle(
      rowOf(id),
    )
    expect([transitionProperty, transitionDuration]).toEqual([
      'background-color',
      '0.15s',
    ])
  }
})

describe('on a phone of 320 px', () => {
  const PHONE: Size = [270, 518]
  /** Whether each letter is inside, because what is cut has its size too. */
  const isInside = (text: Element, box: Element) => {
    const range = document.createRange()
    range.selectNodeContents(text)
    return boxOf(box).right >= range.getBoundingClientRect().right
  }

  it('has the whole name of a long category', async () => {
    const name = ['Living', 'Wohnzimmereinrichtungsgegenständeversicherung']
    const category = { id: 1, name, uri: 'long' }
    await open(PHONE, each({ category }))
    await loaded()
    await page.getByRole('combobox', { name: 'Category' }).click()
    const option = page.getByRole('option', { name: name.join(' / ') })
    await expect.element(option).toBeVisible()
    const menu = get('[data-slot=select-content]')
    expect(isInside(option.element(), menu)).toBe(true)
    expect(boxOf(menu).right).toBeLessThanOrEqual(270)
  })

  it('keeps everything inside when a long category is chosen', async () => {
    const name = ['Living room', 'Sofas and armchairs', 'Corner sofas']
    const category = { id: 1, name, uri: 'long' }
    await open(PHONE, each({ category }))
    await loaded()
    await page.getByRole('searchbox').fill('o')
    const { right } = boxOf(freshButton().element())
    expect(right).toBe(258)
    await page.getByRole('combobox', { name: 'Category' }).click()
    await page.getByRole('option', { name: name.join(' / ') }).click()
    const chosen = get('[aria-label=Category]')
    await expect.poll(() => chosen.textContent).toContain('Corner sofas')
    const parts = get('search').querySelectorAll('button, [type=search]')
    expect(parts).toHaveLength(5)
    for (const part of parts) {
      expect(boxOf(part).right, part.ariaLabel ?? '').toBeLessThanOrEqual(right)
    }
  })

  it('has the whole name of a bundle with a long word', async () => {
    await open(PHONE, each({ name: 'Wohnzimmereinrichtungsgegenstände' }))
    await loaded()
    const row = rowOf(501)
    const name = row.querySelector('.line-clamp-2') as Element
    expect(row.textContent).toMatch(/Custom order$/)
    expect(isInside(name, name)).toBe(true)
    row.click()
    const title = get('h2')
    await expect.element(title).toHaveFocus()
    expect(isInside(title, title.parentElement as Element)).toBe(true)
  })
})

it('keeps the search over a list that scrolls, where there is height', async () => {
  await open([1230, 700])
  await loaded()
  const before = boxOf(get('[data-slot=search]')).top
  scroller().scrollTop = 500
  expect(boxOf(get('[data-slot=search]')).top).toBe(before)
})

it('is at the top of the list after a search', async () => {
  await open([1230, 500])
  await loaded()
  scroller().scrollTop = 500
  await page.getByRole('searchbox').fill('o')
  await expect.poll(() => scroller().scrollTop).toBe(0)
})

it.each([
  ['Category', 'Living'],
  ['Bundle order', 'Centra’s order'],
])('is at the top of the list after the filter %s', async (label, option) => {
  await open([1230, 500])
  await loaded()
  scroller().scrollTop = 500
  await page.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: option }).click()
  await expect.poll(() => scroller().scrollTop).toBe(0)
})

it('keeps room in the search for its button only while there is text', async () => {
  await open([352, 612])
  await loaded()
  const room = () =>
    Number.parseFloat(getComputedStyle(get('input[type=search]')).paddingRight)
  expect(room()).toBe(12)
  await page.getByRole('searchbox').fill('o')
  await expect.poll(room).toBe(44)
})

describe.each([270, 352, 780])('in %i px', (width) => {
  it('moves nothing when the bundles arrive, or an error', async () => {
    const answer = Promise.withResolvers<void>()
    let problem: ProxyProblem | undefined
    await open([width, 612], async (path) => {
      await answer.promise
      if (problem) throw new ProxyFailure(problem)
      return demoProxy(path)
    })
    const measure = () =>
      ['search', '[data-slot=status]', 'footer'].map((one) => {
        const { top, height } = boxOf(get(one))
        return [top, height]
      })
    const before = measure()
    const line = get('[data-slot=status]')
    expect(line.textContent).toBe('Getting the bundles…')
    answer.resolve()
    await loaded()
    expect(measure()).toEqual(before)

    for (const one of Object.keys(PROXY_PROBLEMS) as ProxyProblem[]) {
      problem = one
      const { textContent } = line
      await freshButton().click()
      await expect.poll(() => line.textContent).not.toBe(textContent)
      await isRefreshed()
      const text = get('[data-slot=status] .text-destructive')
      // The same 16 px as on the other side.
      expect(boxOf(text).right, one).toBeLessThanOrEqual(boxOf(line).right - 16)
      expect(measure(), one).toEqual(before)
      expect(line.scrollWidth, one).toBeLessThanOrEqual(line.clientWidth)
      expect(document.documentElement.scrollWidth, one).toBe(width)
    }
  })
})

describe.each([270, 352, 1280])('the counts, in %i px', (width) => {
  /** The lines of each name. Some markets don't sell the last one. */
  const LINES = new Map([
    [515, 1],
    [507, 2],
    [504, width === 270 ? 2 : 1],
  ])
  const ROWS = [...LINES.keys()]
  /** So many are new or missing that a row has the longest text it has room for. */
  const LONG = ROWS.map((id) => ({
    id,
    sections: [
      { id: 1, products: [] },
      {
        id: id * 10,
        products: Array.from({ length: 88 }, (_, index) => 9000 + index),
      },
    ],
  }))

  it('move nothing when they arrive, and fit whole', async () => {
    const answer = Promise.withResolvers<void>()
    const ask: AskProxy = async (path) => {
      if (path.startsWith('bundles/')) await answer.promise
      return demoProxy(path)
    }
    await open([width, 700], ask, LONG)
    await loaded()
    const measure = () =>
      [...get('[data-slot=list-scroller]').querySelectorAll('li')].map((row) =>
        [row, ...row.querySelectorAll('.line-clamp-2, .text-success')].map(
          (one) => {
            const { x, y, width, height } = boxOf(one)
            return [x, y, width, height]
          },
        ),
      )
    const before = measure()
    expect(before.length).toBe(25)
    answer.resolve()
    await expect
      .element(page.getByText(/new, 88 missing$/).first())
      .toBeVisible()
    expect(measure()).toEqual(before)

    for (const id of ROWS) {
      const row = rowOf(id)
      const name = row.querySelector('.line-clamp-2') as Element
      const mark = row.querySelector('.text-success') as Element
      const count = mark.nextElementSibling as Element
      expect(count.textContent).toMatch(/^\d+ new, 88 missing$/)
      const text = document.createRange()
      text.selectNodeContents(count)
      const { left, right, top, bottom, height } = text.getBoundingClientRect()
      expect(height).toBeLessThan(20)
      expect(left).toBeGreaterThanOrEqual(boxOf(name).right)
      expect(right).toBeLessThanOrEqual(boxOf(row).right - 12)
      expect(top).toBeGreaterThanOrEqual(boxOf(mark).bottom - 1)
      expect(bottom).toBeLessThanOrEqual(boxOf(row).bottom)
      const above = boxOf(mark).top - boxOf(row).top
      expect(above).toBeGreaterThanOrEqual(8)
      expect(boxOf(row).bottom - boxOf(count).bottom).toBeCloseTo(above, 1)
      const { lineHeight } = getComputedStyle(name)
      const lines = boxOf(name).height / Number.parseFloat(lineHeight)
      expect(Math.round(lines), name.textContent ?? '').toBe(LINES.get(id))
    }
  })

  it('take no room from a fixed bundle, which never has one', async () => {
    await open([width, 700], demoProxy, [{ id: 506, sections: [] }])
    await loaded()
    const mark = rowOf(506).querySelector('.text-success') as Element
    const text = document.createRange()
    text.selectNodeContents(mark)
    expect(boxOf(mark).width).toBeCloseTo(text.getBoundingClientRect().width, 0)
    const { top, bottom } = boxOf(mark)
    const row = boxOf(rowOf(506))
    expect(top - row.top).toBeCloseTo(row.bottom - bottom, 1)
  })
})

it('can be touched everywhere: at least 44 px in both directions', async () => {
  await open([352, 612])
  await loaded()
  const parts = get('main').querySelectorAll('button, [role=combobox], input')
  expect(parts.length).toBeGreaterThan(25)
  for (const part of parts) {
    if (!part.checkVisibility()) continue
    const name = part.ariaLabel ?? part.textContent ?? ''
    expect(boxOf(part).height, name).toBeGreaterThanOrEqual(44)
    expect(boxOf(part).width, name).toBeGreaterThanOrEqual(44)
  }
})

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each<[string, AskProxy, string | RegExp]>([
    ['the list', demoProxy, 'Custom order'],
    [
      'a list that is loading',
      () => new Promise(() => {}),
      'Getting the bundles…',
    ],
    [
      'a list that can’t be loaded',
      async () => {
        throw new ProxyFailure('down')
      },
      'The bundles can’t be loaded',
    ],
  ])('has no problem that axe finds in %s', async (_, ask, text) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    await open([1230, 700], ask)
    await expect.element(page.getByText(text).first()).toBeVisible()
    // The open bundle comes after the list, and its button then fades to its colours.
    await expect.poll(isStill).toBe(true)
    const { violations } = await axe.run('main')
    expect(violations).toEqual([])
  })
})
