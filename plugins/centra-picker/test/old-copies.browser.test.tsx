import axe from 'axe-core'
import { FieldButton } from 'ui/components/field-button'
import { PackageIcon } from 'ui/lib/icons'
import { oldCopiesText, UPDATED_COPIES } from 'ui/lib/limits'
import { PROXY_PROBLEMS } from 'ui/lib/proxy'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Plugin } from '../src/plugin'
import '../src/style.css'

const [CHAIR, TABLE, MISSING] = [4107, 4205, 999] as const
/** Storyblok's column of 300 and 450 px has 20 px at each side. */
const WIDTHS = [260, 289, 305, 410]
const EACH = WIDTHS.flatMap((width) => [
  { width, isQa: false },
  { width, isQa: true },
])
const NOTHING = () => {}
const LONGEST = '1000 collections'

const setContent = vi.fn(() => new Promise<never>(() => {}))
const setModalOpen = vi.fn()

const touchScreen = (enabled: boolean) =>
  cdp().send(
    'Emulation.setTouchEmulationEnabled' as 'Input.dispatchMouseEvent',
    { enabled, maxTouchPoints: 1 } as never,
  )

beforeEach(async () => {
  setContent.mockClear()
  setModalOpen.mockClear()
  await page.viewport(410, 700)
  document.documentElement.lang = 'en'
  document.documentElement.classList.add('in-field')
  await document.fonts.load('14px "Roboto Variable"')
  await document.fonts.load('500 14px "Roboto Variable"')
})
afterEach(() => touchScreen(false))

/** Where a text is, and not the box that it is in. */
const placeOf = (text: string) => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.textContent?.trim() !== text) continue
    if (node.parentElement?.closest('[aria-live]')) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const { left, right, top, bottom } = range.getBoundingClientRect()
    return { left, right, top, bottom }
  }
  throw new Error(`"${text}" isn't there`)
}
type Place = ReturnType<typeof placeOf>
const areOver = (one: Place, other: Place) =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom

const showButton = (
  width: number,
  props: Partial<React.ComponentProps<typeof FieldButton>>,
) =>
  render(
    <div style={{ width }}>
      <FieldButton
        icon={<PackageIcon />}
        title={LONGEST}
        description=""
        isQa={false}
        isTrying={false}
        onRetry={NOTHING}
        onOpen={NOTHING}
        {...props}
      />
    </div>,
  )

describe.each(EACH)('in $width px, in QA: $isQa', ({ width, isQa }) => {
  const NOTICES = [
    oldCopiesText(1000, 'collection', 0),
    oldCopiesText(1000, 'collection', 1000),
  ]

  it('nothing is higher, and no text is over another', async () => {
    const usual = isQa && width < 305 ? 102 : 86
    for (const description of [...NOTICES, UPDATED_COPIES]) {
      for (const isUpdating of [false, true]) {
        const onUpdate = description === UPDATED_COPIES ? undefined : NOTHING
        const { container, unmount } = await showButton(width, {
          description,
          isQa,
          onUpdate,
          isUpdating,
        })
        expect(container.getBoundingClientRect().height).toBe(usual)
        const said = placeOf(description)
        // Two lines, as any error.
        expect(said.bottom - said.top).toBeLessThanOrEqual(32)
        const places = [placeOf(LONGEST), said]
        if (isQa) places.push(placeOf('QA'))
        if (onUpdate) places.push(placeOf('Updating…'), placeOf('Update'))
        const chevron = container.querySelector('button > svg')
        if (chevron) places.push(chevron.getBoundingClientRect())
        // Both texts of the button are in the same place.
        const others = onUpdate ? places.toSpliced(-2, 1) : places
        for (const [index, one] of others.entries()) {
          for (const other of others.slice(index + 1)) {
            expect(areOver(one, other), description).toBe(false)
          }
        }
        await unmount()
      }
    }
  })

  it('"Update" is in the line of "Try again"', async () => {
    const failed = await showButton(width, {
      isQa,
      proxyProblem: PROXY_PROBLEMS.down,
    })
    const { top, bottom } = placeOf('Try again')
    await failed.unmount()
    await showButton(width, {
      isQa,
      description: NOTICES[0],
      onUpdate: NOTHING,
    })
    expect(placeOf('Update')).toMatchObject({ top, bottom })
  })

  it('nothing moves when the notice arrives, while it updates and after it', async () => {
    const { container } = await render(
      <div style={{ width }}>
        <Plugin
          data={{
            content: {
              format: 1,
              type: 'product',
              items: [{ id: CHAIR }, { id: MISSING }, { id: TABLE }],
            },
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
          actions={{
            setContent,
            setModalOpen,
            requestUserContext: vi.fn(),
          }}
        />
      </div>,
    )
    const places = () => [
      container.getBoundingClientRect().height,
      placeOf('3 products'),
      isQa && placeOf('QA'),
      ...[
        ...document.querySelectorAll(
          '[data-slot=field] > button:first-child, [data-slot=sortable-item]',
        ),
      ].map((one) => {
        const { top, height } = one.getBoundingClientRect()
        return { top, height }
      }),
    ]
    const before = places()
    const button = page.getByRole('button', { name: 'Update', exact: true })
    await expect.element(button).toBeVisible()
    expect(placeOf('1 missing. 2 have new data in Centra.')).toBeDefined()
    expect(places()).toEqual(before)

    const { left, top } = placeOf('Update')
    await button.click()
    await expect
      .element(page.getByRole('button', { name: 'Updating…' }))
      .toBeVisible()
    expect(places()).toEqual(before)
    expect(placeOf('Update')).toMatchObject({ left, top })
    await vi.waitFor(() => placeOf(UPDATED_COPIES))
    expect(places()).toEqual(before)
    expect(setContent).toHaveBeenCalledOnce()
    expect(setModalOpen).not.toHaveBeenCalled()
  })

  it('both buttons can be pressed with a finger', async () => {
    await touchScreen(true)
    expect(matchMedia('(pointer: coarse)').matches).toBe(true)
    const { container } = await showButton(width, {
      isQa,
      description: NOTICES[0],
      onUpdate: NOTHING,
    })
    const [opener, update] = container.querySelectorAll('button')
    const box = update?.getBoundingClientRect() ?? new DOMRect()
    expect(box.height).toBeGreaterThanOrEqual(43.98)
    expect(box.width).toBeGreaterThanOrEqual(43.98)
    const at = (x: number, y: number) =>
      document.elementFromPoint(x, y)?.closest('button')
    // All of it is its own.
    for (const x of [box.left + 1, box.right - 1]) {
      for (const y of [box.top + 1, box.bottom - 1]) {
        expect(at(x, y)).toBe(update)
      }
    }
    // What is left of the other one is as high as the box.
    const { top, bottom, left } = placeOf(LONGEST)
    const field = opener?.getBoundingClientRect() ?? new DOMRect()
    for (const x of [field.left + 5, left + 44]) {
      expect(at(x, field.top + 2)).toBe(opener)
      expect(at(x, (top + bottom) / 2)).toBe(opener)
      expect(at(x, field.bottom - 2)).toBe(opener)
    }
  })
})

it('has no "Update" with an error', async () => {
  const { container } = await showButton(260, {
    onUpdate: NOTHING,
    proxyProblem: PROXY_PROBLEMS.down,
  })
  expect(container.querySelectorAll('button')).toHaveLength(1)
})

const showPlugin = () =>
  render(
    <Plugin
      data={{
        content: { format: 1, type: 'product', items: [{ id: CHAIR }] },
        isModalOpen: false,
        options: { proxyUrl: 'demo', updates: 'off', save: 'uri' },
        storyId: 1,
        storyLang: 'default',
        token: '',
      }}
      actions={{ setContent, setModalOpen, requestUserContext: vi.fn() }}
    />,
  )

it('both buttons work with the keyboard, one after the other', async () => {
  await showPlugin()
  const update = page.getByRole('button', { name: 'Update', exact: true })
  const opener = page.getByRole('button', { name: /^1 product/ })
  await expect.element(update).toBeVisible()
  await userEvent.keyboard('{Tab}')
  await expect.element(opener).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(setModalOpen).toHaveBeenCalledOnce()
  await userEvent.keyboard('{Tab}')
  await expect.element(update).toHaveFocus()
  const text = update.element().querySelector('span')
  expect(text && getComputedStyle(text).outlineStyle).toBe('solid')
  await userEvent.keyboard('{Enter}')
  const updating = page.getByRole('button', { name: 'Updating…' })
  await expect.element(updating).toHaveFocus()
  expect(getComputedStyle(updating.element()).cursor).toBe('default')
  await expect.element(page.getByText(UPDATED_COPIES).first()).toBeVisible()
  await expect.element(opener).toHaveFocus()
  expect(setContent).toHaveBeenCalledOnce()
  expect(setModalOpen).toHaveBeenCalledOnce()
})

it.each(['light', 'dark'])(
  'has no problem that axe finds in the %s theme',
  async (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const { container } = await showPlugin()
    await expect
      .element(page.getByRole('button', { name: 'Update', exact: true }))
      .toBeVisible()
    const { violations } = await axe.run(container)
    document.documentElement.classList.remove('dark')
    expect(violations).toEqual([])
  },
)
