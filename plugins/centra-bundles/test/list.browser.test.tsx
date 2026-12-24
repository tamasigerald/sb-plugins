import axe from 'axe-core'
import { useState } from 'react'
import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { demoProxy } from '../src/demo/proxy'
import { Modal } from '../src/modal'
import { type AskProxy, ProxyFailure } from '../src/proxy'
import '../src/style.css'

const NOTHING = () => {}
/** Two that are missing, and the ones with most lines in their row. */
const ORDERS = [612, 613, 501, 504, 507].map((id) => ({ id, sections: [] }))

function Story({ ask }: { ask: AskProxy }) {
  const [orders, setOrders] = useState(ORDERS)
  return (
    <Modal
      ask={ask}
      orders={orders}
      onRemoveOrder={(id) =>
        setOrders((now) => now.filter((order) => order.id !== id))
      }
      isQa
      version="0.1.0"
      onClose={NOTHING}
    />
  )
}

const setTouch = (enabled: boolean) =>
  cdp().send('Emulation.setTouchEmulationEnabled', {
    enabled,
    maxTouchPoints: 1,
  })
type Size = [width: number, height: number]
const open = async ([width, height]: Size, ask: AskProxy = demoProxy) => {
  await page.viewport(width, height)
  await render(<Story ask={ask} />)
}
const loaded = () =>
  expect.element(page.getByRole('list', { name: 'Bundles' })).toBeVisible()

const boxOf = (element: Element) => element.getBoundingClientRect()
const get = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
const rowOf = (id: number) => get(`[data-bundle="${id}"]`)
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

  it('scrolls the search and the filters away, and then any two bundles fit', async () => {
    await open(SIDE)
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
  })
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
    expect(list.checkVisibility()).toBe(false)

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
  ['Order', 'Centra’s order'],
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
    let problem: 'storyblok' | undefined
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

    // The longest of the texts.
    problem = 'storyblok'
    await page.getByRole('button', { name: /^Get fresh data/ }).click()
    await expect.element(page.getByText(/Storyblok stopped/)).toBeVisible()
    expect(measure()).toEqual(before)
    expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth)
    expect(document.documentElement.scrollWidth).toBe(width)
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
    const { violations } = await axe.run('main')
    expect(violations).toEqual([])
  })
})
