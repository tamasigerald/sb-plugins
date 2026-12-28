// What only a real browser knows of the notice of old copies: its places, its
// sizes, the focus and what axe finds, in the field and in the modal.
import axe from 'axe-core'
import { FieldButton } from 'ui/components/field-button'
import type { PickerNotice } from 'ui/components/picker'
import { PickerSelection } from 'ui/components/picker-selection'
import { demoProxy } from 'ui/demo/proxy'
import { PackageIcon } from 'ui/lib/icons'
import { otherTypeText, TYPES } from 'ui/lib/item-types'
import {
  NO_OLD_COPIES,
  oldCopiesText,
  openToUpdateText,
  UPDATED_COPIES,
} from 'ui/lib/limits'
import { STOPPED } from 'ui/lib/proxy'
import { showTheme } from 'ui/lib/theme'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Plugin } from '../src/plugin'
import { Story } from './modal-story'
import '../src/style.css'

const [CHAIR, TABLE, MISSING] = [4107, 4205, 999] as const
const CONTENT = {
  format: 1,
  type: 'product',
  items: [{ id: CHAIR }, { id: MISSING }, { id: TABLE }],
}
const NOTHING = () => {}
const LONGEST = '1000 collections'

const touchScreen = (enabled: boolean) =>
  cdp().send(
    'Emulation.setTouchEmulationEnabled' as 'Input.dispatchMouseEvent',
    { enabled, maxTouchPoints: 1 } as never,
  )

beforeEach(async () => {
  sessionStorage.clear()
  document.documentElement.lang = 'en'
  await document.fonts.load('14px "Roboto Variable"')
  await document.fonts.load('500 14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  vi.unstubAllGlobals()
  await touchScreen(false)
})

const get = (selector: string) => {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`There is no ${selector}`)
  return element
}
const boxOf = (element: Element) => element.getBoundingClientRect()
/** Where a text is, and not the box that it is in. */
const placeOf = (element: Element) => {
  const range = document.createRange()
  range.selectNodeContents(element)
  return range.getBoundingClientRect()
}
const colourOf = (element: Element) => getComputedStyle(element).color
/** #645020, the text of a warning. */
const WARNING = 'rgb(100, 80, 32)'

describe('in the field', () => {
  /** Storyblok's column of 300 and 450 px has 20 px at each side. */
  const WIDTHS = [260, 289, 305, 410]
  const EACH = WIDTHS.flatMap((width) => [
    { width, isQa: false },
    { width, isQa: true },
  ])
  const setContent = vi.fn(() => new Promise<never>(() => {}))
  const setModalOpen = vi.fn()

  beforeEach(async () => {
    setContent.mockClear()
    setModalOpen.mockClear()
    await page.viewport(410, 700)
    showTheme('field')
  })

  const showPlugin = (width: number, isQa: boolean) =>
    render(
      <div style={{ width }}>
        <Plugin
          data={{
            content: CONTENT,
            isModalOpen: false,
            options: {
              proxyUrl: 'demo',
              updates: 'off',
              save: 'uri',
              environment: isQa ? 'qa' : 'production',
            },
            storyId: 1,
            storyLang: 'default',
            token: '',
          }}
          actions={{ setContent, setModalOpen, requestUserContext: vi.fn() }}
        />
      </div>,
    )

  describe.each(EACH)('of $width px, in QA: $isQa', ({ width, isQa }) => {
    it.each([
      ...TYPES.flatMap((type) => [
        openToUpdateText(1, type, 0),
        openToUpdateText(1000, type, 0),
      ]),
      openToUpdateText(1, 'product', 1),
      openToUpdateText(1000, 'collection', 1000),
    ])('"%s" fits in two lines', async (notice) => {
      const { container } = await render(
        <div style={{ width }}>
          <FieldButton
            icon={<PackageIcon />}
            title={LONGEST}
            description=""
            notice={notice}
            isQa={isQa}
            isTrying={false}
            onRetry={NOTHING}
            onOpen={NOTHING}
          />
        </div>,
      )
      expect(boxOf(container).height).toBe(isQa && width < 305 ? 102 : 86)
      const said = page.getByText(notice).element()
      expect(placeOf(said).height).toBeLessThanOrEqual(32)
      expect(said.scrollWidth).toBeLessThanOrEqual(said.clientWidth)
      expect(colourOf(said)).toBe(WARNING)
    })

    it('nothing moves when it arrives, and all of the box opens the modal', async () => {
      const { container } = await showPlugin(width, isQa)
      const places = () => [
        boxOf(container).height,
        placeOf(page.getByText('3 products').element()),
        ...[
          ...document.querySelectorAll(
            '[data-slot=field] > button, [data-slot=sortable-item]',
          ),
        ].map((one) => [boxOf(one).top, boxOf(one).height]),
      ]
      const before = places()
      // A screen reader hears the same text in another place.
      await expect
        .poll(() => get('[data-slot=field]').textContent)
        .toContain('1 missing. 2 have new data. Open to update.')
      expect(places()).toEqual(before)
      const buttons = container.querySelectorAll('[data-slot=field] button')
      expect(buttons).toHaveLength(1)
      const { left, right, top, bottom } = boxOf(buttons[0] as Element)
      for (const x of [left + 5, right - 5]) {
        for (const y of [top + 5, bottom - 5]) {
          expect(document.elementFromPoint(x, y)?.closest('button')).toBe(
            buttons[0],
          )
        }
      }
      await userEvent.click(buttons[0] as Element)
      expect(setModalOpen).toHaveBeenCalledOnce()
      expect(setContent).not.toHaveBeenCalled()
    })
  })

  it.each(['light', 'dark'])(
    'has no problem that axe finds in the %s theme',
    async (theme) => {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      const { container } = await showPlugin(410, false)
      await expect
        .poll(() => get('[data-slot=field]').textContent)
        .toMatch(/Open to update\.$/)
      const { violations } = await axe.run(container)
      expect(violations).toEqual([])
    },
  )
})

describe('in the modal', () => {
  const line = () => get('[data-slot=picker-notice]')
  const said = () => line().querySelector('p') as Element
  const update = () => page.getByRole('button', { name: 'Update', exact: true })
  const opener = () => page.getByRole('button', { name: /^3 picked/ })

  const openerText = () => opener().element().textContent

  /** The demo behind an address, which answers when a test says so. */
  const serve = () => {
    const proxy = {
      wait: Promise.resolve(),
      isDown: false,
      code: undefined as string | undefined,
    }
    vi.stubGlobal('fetch', async (input: string | URL) => {
      await proxy.wait
      if (proxy.isDown) throw new TypeError('Failed to fetch')
      if (proxy.code)
        return Response.json({ error: { code: proxy.code } }, { status: 500 })
      return Response.json(
        await demoProxy(String(input).split('/v1/')[1] ?? ''),
      )
    })
    return proxy
  }
  const open = async (width: number, more: Record<string, string> = {}) => {
    await page.viewport(width, 612)
    showTheme('modal')
    await render(
      <Story
        content={CONTENT}
        options={{
          proxyUrl: 'https://proxy.example.com',
          save: 'uri',
          ...more,
        }}
      />,
    )
  }
  const openSelection = async (width: number) => {
    if (width < 768) await opener().click()
  }

  it.each([270, 352, 767, 768, 1230])(
    'moves nothing when it arrives, while it updates, fails and ends, in %i px',
    async (width) => {
      const proxy = serve()
      let answer = Promise.withResolvers<void>()
      const hold = () => {
        answer = Promise.withResolvers<void>()
        proxy.wait = answer.promise
      }
      hold()
      await open(width)
      await openSelection(width)
      const places = () => [
        boxOf(line()).top,
        boxOf(line()).height,
        ...[...document.querySelectorAll('[data-slot=sortable-item]')].map(
          (one) => boxOf(one).top,
        ),
      ]
      expect(said().textContent).toBe('Checking for new data…')
      const [top, height] = places()
      answer.resolve()
      await expect.element(update()).toBeVisible()
      expect(said().textContent).toBe('2 products have new data in Centra.')
      expect(colourOf(said())).toBe(WARNING)
      const before = places()
      expect(before.slice(0, 2)).toEqual([top, height])
      const text = placeOf(said())
      const button = boxOf(update().element())

      hold()
      await update().click()
      const updating = page.getByRole('button', { name: 'Updating…' })
      await expect.element(updating).toHaveFocus()
      expect(getComputedStyle(updating.element()).cursor).toBe('default')
      expect(places()).toEqual(before)
      expect(placeOf(said())).toEqual(text)
      // Once the press has ended.
      await expect
        .poll(() => boxOf(updating.element()).toJSON())
        .toEqual(button.toJSON())

      proxy.isDown = true
      answer.resolve()
      const again = line().querySelector.bind(line(), 'button')
      await expect.poll(() => said().textContent).toBe(STOPPED.down)
      expect(places()).toEqual(before)
      expect(document.activeElement).toBe(again())
      expect(again()?.textContent).toBe('Try again')

      proxy.isDown = false
      await userEvent.keyboard('{Enter}')
      await expect.poll(() => said().textContent).toBe(UPDATED_COPIES)
      expect(places()).toEqual(before)
      await expect
        .element(page.getByRole('heading', { name: 'Selection' }))
        .toHaveFocus()
      expect(document.documentElement.scrollWidth).toBe(width)
    },
  )

  const action = (label: string) => ({
    label,
    isBusy: false,
    onPress: NOTHING,
  })
  const NOTICES: PickerNotice[] = [
    ...TYPES.flatMap((type) =>
      ['Update', 'Updating…'].map((label) => ({
        text: oldCopiesText(1000, type),
        action: action(label),
      })),
    ),
    ...Object.values(STOPPED).flatMap((text) => [
      { text, action: action('Try again') },
      { text, action: action('Trying…') },
    ]),
    { text: 'Getting fresh data…', action: action('Updating…') },
    { text: otherTypeText('collection') },
    { text: 'Checking for new data…' },
    { text: NO_OLD_COPIES },
    { text: UPDATED_COPIES },
  ]
  it.each(
    [270, 320, 448].flatMap((width) => [
      { width, isTouch: false },
      { width, isTouch: true },
    ]),
  )(
    'is as high with every text in $width px, with a finger: $isTouch',
    async ({ width, isTouch }) => {
      await touchScreen(isTouch)
      await page.viewport(500, 612)
      for (const notice of NOTICES) {
        const { unmount } = await render(
          <div
            className="@container"
            style={{ width }}
          >
            <PickerSelection
              kind={{
                one: 'product',
                many: 'products',
                hasPicture: true,
                hasPrice: false,
              }}
              items={[{ id: 1, label: 'One', name: 'One' }]}
              notice={notice}
              onNoticeDone={NOTHING}
              onReorder={NOTHING}
              onRemove={NOTHING}
              onBack={NOTHING}
            />
          </div>,
        )
        expect(boxOf(line()).height, notice.text).toBe(isTouch ? 60 : 52)
        expect(placeOf(said()).height, notice.text).toBeLessThanOrEqual(32)
        expect(line().scrollWidth).toBeLessThanOrEqual(line().clientWidth)
        const button = line().querySelector('button')
        if (button) {
          expect(boxOf(button).width, notice.action?.label).toBe(84)
          expect(boxOf(button).height).toBeGreaterThanOrEqual(
            isTouch ? 43.98 : 28,
          )
        }
        await unmount()
      }
    },
  )

  it.each([270, 352])(
    'is announced on the button of the selection, in %i px',
    async (width) => {
      const proxy = serve()
      const answer = Promise.withResolvers<void>()
      proxy.wait = answer.promise
      await open(width)
      const places = () => {
        const { top, right } = boxOf(get('[data-slot=status] + button > span'))
        return [
          boxOf(get('[data-slot=list-scroller]')).top,
          boxOf(get('[data-slot=status]')).top,
          right,
          top > boxOf(get('search')).bottom,
        ]
      }
      const before = places()
      expect(openerText()).not.toContain('to update')
      answer.resolve()
      await expect.poll(openerText).toContain('2 to update')
      expect(places()).toEqual(before)
      expect(document.documentElement.scrollWidth).toBe(width)

      await opener().click()
      await expect.element(update()).toBeVisible()
      await update().click()
      await expect.poll(() => said().textContent).toBe(UPDATED_COPIES)
      await page.getByRole('button', { name: 'All products' }).click()
      await expect.element(opener()).toHaveFocus()
      expect(openerText()).not.toContain('to update')
    },
  )

  it.each([270, 352])(
    'leaves room for what the results say, in %i px',
    async (width) => {
      const proxy = serve()
      await open(width, { max: '3' })
      await expect.poll(openerText).toContain('2 to update')
      const isWhole = () => {
        const text = get('[data-slot=status] > span')
        expect(placeOf(text).height).toBeLessThanOrEqual(44)
        expect(boxOf(text).right).toBeLessThanOrEqual(
          boxOf(opener().element()).left,
        )
        expect(document.documentElement.scrollWidth).toBe(width)
      }
      const status = () => get('[data-slot=status]').textContent
      await expect.poll(status).toMatch(/^3 of 3 picked/)
      isWhole()
      for (const [code, text] of Object.entries({
        storyblok_unavailable: STOPPED.storyblok,
        misconfigured: STOPPED.settings,
      })) {
        proxy.code = code
        await page.getByRole('button', { name: /^Get fresh data/ }).click()
        await expect.poll(status).toContain(text)
        isWhole()
      }
    },
  )

  it.each([270, 352])('can be touched, in %i px', async (width) => {
    await touchScreen(true)
    serve()
    await open(width)
    await expect.poll(openerText).toContain('2 to update')
    const isLarge = (element: Element) => {
      // The layout of Chrome counts in parts of 1/64 px.
      expect(boxOf(element).height).toBeGreaterThanOrEqual(43.98)
      expect(boxOf(element).width).toBeGreaterThanOrEqual(43.98)
    }
    isLarge(opener().element())
    await opener().click()
    isLarge(update().element())
    const back = page.getByRole('button', { name: 'All products' })
    expect(boxOf(update().element()).top).toBeGreaterThanOrEqual(
      boxOf(back.element()).bottom,
    )
    expect(document.documentElement.scrollWidth).toBe(width)
  })

  it.each([
    [780, 276],
    [352, 300],
  ])(
    'scrolls away with the selection where there is little height, in %i × %i px',
    async (width, height) => {
      serve()
      await open(width)
      await page.viewport(width, height)
      await openSelection(width)
      await expect.element(update()).toBeVisible()
      const pane = get('section[aria-labelledby]')
      const { top } = boxOf(line())
      pane.scrollTop = 1000
      expect(pane.scrollTop).toBeGreaterThan(50)
      expect(boxOf(line()).top).toBeCloseTo(top - pane.scrollTop, 0)
      // The focus brings it back.
      update().element().focus()
      expect(boxOf(line()).top).toBeGreaterThanOrEqual(boxOf(pane).top - 12)
      expect(boxOf(update().element()).bottom).toBeLessThanOrEqual(
        boxOf(get('footer')).top,
      )
    },
  )

  it('is after the title of the selection with the keyboard', async () => {
    serve()
    await open(1230)
    await expect.element(update()).toBeVisible()
    get('section[aria-labelledby] h2').focus()
    await userEvent.tab()
    await expect.element(update()).toHaveFocus()
    expect(getComputedStyle(update().element()).outlineStyle).toBe('solid')
    await userEvent.tab()
    expect(document.activeElement?.matches('[data-slot=sortable-handle]')).toBe(
      true,
    )
  })

  it.each([
    ['light', 1230],
    ['dark', 1230],
    ['light', 352],
    ['dark', 352],
  ])(
    'has no problem that axe finds in the %s theme, in %i px',
    async (theme, width) => {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      serve()
      await page.viewport(width, 612)
      await render(
        <Story
          content={CONTENT}
          options={{ proxyUrl: 'https://proxy.example.com', save: 'uri' }}
        />,
      )
      const check = async () => {
        await expect
          .poll(() =>
            document
              .getAnimations()
              .some((one) => one instanceof CSSTransition),
          )
          .toBe(false)
        const { violations } = await axe.run('main')
        expect(violations).toEqual([])
      }
      await expect.poll(() => said().textContent).toMatch(/new data in Centra/)
      await check()
      await openSelection(width)
      await check()
      await update().click()
      await expect.poll(() => said().textContent).toBe(UPDATED_COPIES)
      await check()
    },
  )
})
