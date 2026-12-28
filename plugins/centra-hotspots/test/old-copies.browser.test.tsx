// What only a real browser knows of the notice of old copies: its places, its
// sizes, the keyboard and what axe finds.
import axe from 'axe-core'
import { demoProxy } from 'ui/demo/proxy'
import { oldCopiesText, UPDATED_COPIES } from 'ui/lib/limits'
import { PROXY_PROBLEMS } from 'ui/lib/proxy'
import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { DEMO_LOOK } from '../src/demo/look'
import { LookField } from '../src/field'
import { Plugin } from '../src/plugin'
import '../src/style.css'

const MISSING = 999
const NOTHING = () => {}
/** Four products of the invented store and a missing one, two of them unplaced. */
const CONTENT = {
  format: 1,
  ...DEMO_LOOK,
  products: [...DEMO_LOOK.products, { id: MISSING }],
}
const COUNTS = '5 products, 2 unplaced'
const NOTICE = '1 missing. 4 have new data in Centra.'

/** Storyblok's column of 300 and 450 px has 20 px at each side. */
const WIDTHS = [260, 289, 304, 305, 349, 350, 410]
const EACH = WIDTHS.flatMap((width) => [
  { width, isQa: false },
  { width, isQa: true },
])

const setContent = vi.fn(() => new Promise<never>(() => {}))
const setModalOpen = vi.fn()

const touchScreen = (enabled: boolean) =>
  cdp().send(
    'Emulation.setTouchEmulationEnabled' as 'Input.dispatchMouseEvent',
    { enabled, maxTouchPoints: 1 } as never,
  )

beforeEach(async () => {
  sessionStorage.clear()
  setContent.mockClear()
  setModalOpen.mockClear()
  await page.viewport(410, 700)
  document.documentElement.lang = 'en'
  showTheme('field')
  await document.fonts.load('14px "Roboto Variable"')
  await document.fonts.load('500 14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  vi.unstubAllGlobals()
  await touchScreen(false)
})

/** The demo behind an address, which answers when a test says so. */
const serve = () => {
  const proxy = { wait: Promise.resolve(), isDown: false }
  vi.stubGlobal('fetch', async (input: string | URL) => {
    await proxy.wait
    if (proxy.isDown) throw new TypeError('Failed to fetch')
    return Response.json(await demoProxy(String(input).split('/v1/')[1] ?? ''))
  })
  return {
    /** Until the function that it gives is called. */
    hold: () => {
      const { promise, resolve } = Promise.withResolvers<void>()
      proxy.wait = promise
      return (isDown = false) => {
        proxy.isDown = isDown
        resolve()
      }
    },
  }
}

const showPlugin = (width: number, isQa: boolean, content: object = CONTENT) =>
  render(
    <div style={{ width }}>
      <Plugin
        data={{
          content,
          isModalOpen: false,
          options: {
            proxyUrl: 'https://proxy.example.com',
            updates: 'off',
            save: 'uri',
            environment: isQa ? 'qa' : 'production',
          },
          storyId: 1,
          storyLang: 'default',
          token: 'preview-token',
        }}
        actions={{
          setContent,
          setModalOpen,
          requestUserContext: vi.fn(),
          selectAsset: () => new Promise(() => {}),
        }}
      />
    </div>,
  )

const button = (name: string) => page.getByRole('button', { name, exact: true })
const field = () => {
  const element = document.querySelector<HTMLElement>('[data-slot=field]')
  if (!element) throw new Error('There is no field')
  return element
}
/** Where a text is, and not the box that it is in. */
const placeOf = (element: Element) => {
  const range = document.createRange()
  range.selectNodeContents(element)
  return range.getBoundingClientRect()
}
const textAt = (index: number) => {
  const text = field().querySelectorAll('p')[index]
  if (!text) throw new Error('A text is not there')
  return text
}
const counts = () => textAt(0)
/** Without what the width hides. */
const shownCounts = () =>
  [...counts().childNodes]
    .filter((node) => !(node instanceof Element) || node.checkVisibility())
    .map(({ textContent }) => textContent)
    .join('')
const said = () => textAt(1)
const areOver = (one: DOMRect, other: DOMRect) =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom

/** Its texts are in one line, or two, and none is over another. */
const checkFit = (isQa: boolean) => {
  expect(placeOf(counts()).height, counts().textContent).toBeLessThan(20)
  expect(placeOf(said()).height, said().textContent).toBeLessThanOrEqual(32)
  const line = [...(counts().parentElement?.children ?? [])]
  const places = line.map(placeOf)
  expect(places.length).toBeGreaterThanOrEqual(isQa ? 2 : 1)
  for (const [index, one] of places.entries()) {
    for (const other of places.slice(index + 1)) {
      expect(areOver(one, other), line[index]?.textContent ?? '').toBe(false)
    }
  }
  const { right } = field().getBoundingClientRect()
  expect(places.at(-1)?.right).toBeLessThanOrEqual(right - 12)
}

describe.each(EACH)('in $width px, in QA: $isQa', ({ width, isQa }) => {
  it('nothing moves when it arrives, while it updates, fails and ends', async () => {
    const proxy = serve()
    let answer = proxy.hold()
    const { container } = await showPlugin(width, isQa)
    const places = () => [
      container.getBoundingClientRect().height,
      // The size of the counts can change, and not the line that they are in.
      counts().parentElement?.getBoundingClientRect().toJSON(),
      placeOf(counts()).left,
      placeOf(said()).left,
      ...[...document.querySelectorAll('[data-slot=button]')]
        .slice(-2)
        .map((one) => one.getBoundingClientRect().toJSON()),
    ]
    const before = places()
    expect(counts().textContent).toBe(COUNTS)

    answer()
    await expect.element(button('Update')).toBeVisible()
    expect(said().textContent).toBe(NOTICE)
    expect(places()).toEqual(before)
    checkFit(isQa)
    const place = button('Update').element().getBoundingClientRect().toJSON()
    const size = placeOf(counts()).toJSON()

    answer = proxy.hold()
    await button('Update').click()
    const updating = button('Updating…')
    await expect.element(updating).toHaveFocus()
    expect(getComputedStyle(updating.element()).cursor).toBe('default')
    expect(said().textContent).toBe(NOTICE)
    expect(places()).toEqual(before)
    expect(placeOf(counts()).toJSON()).toEqual(size)
    // Once the press has ended.
    await expect
      .poll(() => updating.element().getBoundingClientRect().toJSON())
      .toEqual(place)
    checkFit(isQa)

    answer(true)
    await expect.element(button('Try again')).toHaveFocus()
    expect(said().textContent).toBe(PROXY_PROBLEMS.down)
    expect(places()).toEqual(before)
    checkFit(isQa)
    expect(setContent).not.toHaveBeenCalled()

    proxy.hold()()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => said().textContent).toBe(UPDATED_COPIES)
    await expect.element(button('Edit look')).toHaveFocus()
    expect(counts().textContent).toBe(`${COUNTS}, 1 missing`)
    expect(places()).toEqual(before)
    checkFit(isQa)
    expect(setContent).toHaveBeenCalledOnce()
    expect(setModalOpen).not.toHaveBeenCalled()
  })

  it.each([
    { count: 1, missing: 0 },
    { count: 99, missing: 0 },
    { count: 99, missing: 98 },
    { count: 100, missing: 0 },
    { count: 120, missing: 119 },
    { count: 1000, missing: 999 },
  ])(
    'fits in the same height with $count products, $missing missing',
    async ({ count, missing }) => {
      const products = Array.from({ length: count }, (_, id) => ({
        id: id + 1,
      }))
      const [first = { id: 1 }] = products
      const old = Math.max(1, count - missing)
      const unplaced = count - 1
      const usual =
        unplaced > 0 ? `${count} products, ${unplaced} unplaced` : '1 product'
      const short =
        isQa && width < 350 && count > 99
          ? `${unplaced} of ${count} unplaced`
          : usual
      const notice = oldCopiesText(old, 'product', missing)
      const states = [
        { old: 0, title: usual },
        { old, title: short, text: notice },
        { old, isUpdating: true, title: short, text: notice },
        {
          old: 0,
          isUpdated: true,
          title: missing > 0 ? `${short}, ${missing} missing` : usual,
          text: UPDATED_COPIES,
        },
      ]
      const heights = new Set<number>()
      for (const { title, text, ...state } of states) {
        const { container, unmount } = await render(
          <div style={{ width }}>
            <LookField
              look={{
                ...DEMO_LOOK,
                products,
                points: [{ x: 50, y: 50, products: [first.id] }],
              }}
              missing={missing}
              copies={{
                hasCopies: true,
                isUpdated: false,
                isUpdating: false,
                ...state,
                update: async () => {},
              }}
              onUpdateGone={NOTHING}
              labelOf={String}
              onEdit={NOTHING}
              onAnswer={NOTHING}
              onBrokenImage={NOTHING}
              openedAt={1}
              isQa={isQa}
              isTrying={false}
              isRefused={false}
              onRetry={NOTHING}
              onChoose={NOTHING}
            />
          </div>,
        )
        expect(shownCounts()).toBe(title)
        if (text) expect(said().textContent).toBe(text)
        checkFit(isQa)
        expect(container.firstElementChild?.scrollWidth).toBe(width)
        heights.add(container.getBoundingClientRect().height)
        await unmount()
      }
      expect(heights.size).toBe(1)
    },
  )

  it('has three buttons for a finger, and each one is its own', async () => {
    await touchScreen(true)
    expect(matchMedia('(pointer: coarse)').matches).toBe(true)
    serve()
    await showPlugin(width, isQa)
    await expect.element(button('Update')).toBeVisible()
    const all = [...document.querySelectorAll('button')]
    expect(all.map(({ textContent }) => textContent)).toEqual([
      'Update',
      'Change image',
      'Edit look',
    ])
    for (const one of all) {
      const box = one.getBoundingClientRect()
      // The layout of Chrome counts in parts of 1/64 px.
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.98)
      // Its corners are round.
      for (const x of [box.left + 4, box.right - 4]) {
        for (const y of [box.top + 4, box.bottom - 4]) {
          expect(document.elementFromPoint(x, y)?.closest('button')).toBe(one)
        }
      }
    }
  })
})

it('leaves one count in its usual size in a narrow column', async () => {
  serve()
  await showPlugin(260, false, { ...CONTENT, view: 'list' })
  await expect.element(button('Update')).toBeVisible()
  expect(counts().textContent).toBe('5 products')
  expect(getComputedStyle(counts()).fontSize).toBe('14px')
})

it('works with the keyboard, one button after the other', async () => {
  serve()
  await showPlugin(410, false)
  await expect.element(button('Update')).toBeVisible()
  await userEvent.tab()
  await expect.element(button('Update')).toHaveFocus()
  const { outlineStyle, outlineWidth } = getComputedStyle(
    button('Update').element(),
  )
  expect([outlineStyle, outlineWidth]).toEqual(['solid', '2px'])
  await userEvent.tab()
  await expect.element(button('Change image')).toHaveFocus()
  await userEvent.tab()
  await expect.element(button('Edit look')).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(setModalOpen).toHaveBeenCalledOnce()
  await userEvent.tab({ shift: true })
  await userEvent.tab({ shift: true })
  await userEvent.keyboard('{Enter}')
  await expect.element(button('Updating…')).toHaveFocus()
  await expect.element(button('Edit look')).toHaveFocus()
  expect(setContent).toHaveBeenCalledOnce()
})

it.each(['light', 'dark'])(
  'has no problem that axe finds in the %s theme',
  async (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const proxy = serve()
    const { container } = await showPlugin(410, true)
    await expect.element(button('Update')).toBeVisible()
    const problems = async () => (await axe.run(container)).violations
    expect(await problems()).toEqual([])
    const answer = proxy.hold()
    await button('Update').click()
    await expect.element(button('Updating…')).toBeVisible()
    expect(await problems()).toEqual([])
    answer()
    await expect.poll(() => said().textContent).toBe(UPDATED_COPIES)
    expect(await problems()).toEqual([])
  },
)
