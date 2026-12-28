import axe from 'axe-core'
import { limitOf, missingText } from 'ui/lib/limits'
import { PROXY_PROBLEMS } from 'ui/lib/proxy'
import { toast } from 'ui/lib/toast'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { DEMO_LOOK } from '../src/demo/look'
import { EmptyField, LookField } from '../src/field'
import type { Look } from '../src/look'
import { Plugin } from '../src/plugin'
import '../src/style.css'

const drawing = (width: number, height: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path fill="#d8d2c4" d="M0 0h${width}v${height}H0z"/></svg>`,
  )}`
const withFile = (filename: string): Look => ({
  ...DEMO_LOOK,
  image: { id: 2, filename },
})
const BROKEN = withFile('data:image/png,nothing')
/** An address that doesn’t exist, so nothing is asked for. */
const assetOf = (width: number, height: number) =>
  withFile(`https://example.invalid/f/1001/${width}x${height}/abc/invented.svg`)

const NOTHING = () => {}
type FieldProps = React.ComponentProps<typeof LookField>
const STATUS = {
  isQa: false,
  isTrying: false,
  isRefused: false,
  onRetry: NOTHING,
  onChoose: NOTHING,
}
const NO_COPIES: FieldProps['copies'] = {
  hasCopies: false,
  isUpdated: false,
  isUpdating: false,
  old: 0,
  update: async () => {},
}
const showField = (width: number, props: Partial<FieldProps> = {}) =>
  render(
    <div style={{ width }}>
      <LookField
        look={DEMO_LOOK}
        missing={0}
        copies={NO_COPIES}
        onUpdateGone={NOTHING}
        labelOf={(id) => `Product ${id}`}
        onEdit={NOTHING}
        onAnswer={NOTHING}
        onBrokenImage={NOTHING}
        openedAt={1}
        {...STATUS}
        {...props}
      />
    </div>,
  )

const showPlugin = (
  content: unknown,
  options: Record<string, string> = {},
  selectAsset: () => Promise<unknown> = () => new Promise(() => {}),
) =>
  render(
    <Plugin
      data={{
        content,
        isModalOpen: false,
        options: { proxyUrl: 'demo', updates: 'off', ...options },
        storyId: 1,
        storyLang: 'default',
        token: '',
      }}
      actions={{
        setContent: () => new Promise(() => {}),
        setModalOpen: vi.fn(),
        requestUserContext: vi.fn(),
        selectAsset: selectAsset as never,
      }}
    />,
  )
/** What the asset selector gives, from an address that doesn’t exist. */
const NEW_IMAGE = {
  id: 3,
  filename: 'https://example.invalid/f/1/300x200/abc/new.svg',
}
const chooseNew = async () => {
  await page.getByRole('button', { name: 'Change image' }).click()
  await expect.element(page.getByRole('group')).toBeVisible()
}

const boxOf = (selector: string) => {
  const box = document.querySelector(selector)?.getBoundingClientRect()
  if (!box) throw new Error(`There is no ${selector}`)
  return box
}
const place = () => boxOf('[data-slot=look-image]')
const isLoaded = () =>
  vi.waitFor(() => expect(document.querySelector('.animate-pulse')).toBeNull())

const touchScreen = (enabled: boolean) =>
  cdp().send(
    'Emulation.setTouchEmulationEnabled' as 'Input.dispatchMouseEvent',
    { enabled, maxTouchPoints: 1 } as never,
  )

beforeEach(async () => {
  await page.viewport(335, 700)
  document.documentElement.lang = 'en'
  document.documentElement.classList.add('in-field')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(() => {
  document.documentElement.classList.remove('dark')
  toast.dismiss()
})

// Storyblok's column is 300 to 450 px wide, with 20 px at each side.
describe.each([260, 289, 335, 410])('in %i px', (width) => {
  it.each([false, true])(
    'nothing moves when a text or an error arrives, in QA: %s',
    async (isQa) => {
      const heightOf = async (props: Partial<FieldProps>) => {
        const { container, unmount } = await showField(width, {
          isQa,
          ...props,
        })
        const { height } = container.getBoundingClientRect()
        expect(container.firstElementChild?.scrollWidth).toBe(width)
        for (const button of container.querySelectorAll('button')) {
          expect(button.scrollWidth, button.textContent).toBeLessThanOrEqual(
            button.clientWidth,
          )
        }
        await unmount()
        return height
      }
      const many: Look = {
        ...DEMO_LOOK,
        products: Array.from({ length: 120 }, (_, id) => ({ id: id + 1 })),
      }
      const manyPoints: Look = {
        ...many,
        points: many.products
          .slice(1)
          .map(({ id }) => ({ x: 50, y: 50, products: [id] })),
      }
      const twenty: Look = { ...many, products: many.products.slice(0, 20) }
      const usual = await heightOf({})
      const states: Partial<FieldProps>[] = [
        { look: { ...DEMO_LOOK, view: 'list' } },
        { look: { ...DEMO_LOOK, products: [], points: [] } },
        { look: many },
        { look: manyPoints },
        { missing: 1 },
        { missing: 120, look: many },
        { max: 1 },
        { missing: 20, look: many, max: 100 },
        { isRefused: true },
        { isRefused: true, missing: 20, look: twenty },
        { isRefused: true, missing: 120, look: many },
        { asked: DEMO_LOOK.image },
        ...Object.values(PROXY_PROBLEMS).map((proxyProblem) => ({
          proxyProblem,
        })),
        { proxyProblem: PROXY_PROBLEMS.down, isTrying: true },
      ]
      for (const state of states) {
        expect(await heightOf(state), JSON.stringify(state)).toBe(usual)
      }
    },
  )

  it('the field without an image is as high as the others', async () => {
    const heights = new Set<number>()
    const states = [
      {},
      { isRefused: true },
      ...Object.values(PROXY_PROBLEMS).map((proxyProblem) => ({
        proxyProblem,
      })),
    ]
    for (const state of states) {
      const { container, unmount } = await render(
        <div style={{ width }}>
          <EmptyField
            isUnreadable={false}
            {...STATUS}
            {...state}
          />
        </div>,
      )
      heights.add(container.getBoundingClientRect().height)
      await unmount()
    }
    expect([...heights]).toEqual([86])
  })
})

it.each<[string, number, Partial<FieldProps>, string]>([
  ['small in a narrow column', 289, { isRefused: true, missing: 1 }, '12px'],
  ['usual in a wide one', 335, { isRefused: true, missing: 1 }, '14px'],
  ['usual when the text has the missing ones', 289, { missing: 1 }, '14px'],
  ['usual when none is missing', 289, { isRefused: true }, '14px'],
])('the size of the counts is %s', async (_, width, props, size) => {
  await showField(width, props)
  const counts = page.getByText(/^4 products, 1 unplaced/).element()
  expect(getComputedStyle(counts).fontSize).toBe(size)
})

it('keeps the usual counts of a list, which has no unplaced ones', async () => {
  const products = Array.from({ length: 120 }, (_, id) => ({ id: id + 1 }))
  await showField(260, {
    isQa: true,
    isRefused: true,
    missing: 20,
    look: { ...DEMO_LOOK, view: 'list', products },
  })
  await expect
    .element(page.getByText('120 products, 20 missing', { exact: true }))
    .toBeVisible()
})

describe('the place of the image', () => {
  it.each<[string, Look, number]>([
    ['the proportions of its address', assetOf(1200, 600), 333 / 2],
    ['4:3 without them', BROKEN, 250],
    ['at most 320 px', assetOf(600, 1200), 320],
    ['at least 96 px', assetOf(4000, 200), 96],
  ])('has %s, also when it can’t be loaded', async (_, look, height) => {
    const onBrokenImage = vi.fn()
    await showField(335, { look, onBrokenImage })
    const before = place().height
    expect(before).toBeCloseTo(height, 0)
    await vi.waitFor(() => expect(onBrokenImage).toHaveBeenCalledOnce())
    await expect.element(page.getByText(/can’t be loaded/)).toBeVisible()
    expect(place().height).toBe(before)
    expect(document.querySelectorAll('[data-slot=point]')).toHaveLength(2)
  })

  it('stays when the image has other proportions, and the points are on it', async () => {
    await showField(335, {
      look: {
        ...withFile(drawing(300, 600)),
        points: [
          { x: 0, y: 50, products: [4301] },
          { x: 50, y: 25, products: [4301] },
          { x: 100, y: 100, products: [4301] },
        ],
      },
    })
    expect(place().height).toBeCloseTo(250, 0)
    await isLoaded()
    expect(place().height).toBeCloseTo(250, 0)
    const image = boxOf('img')
    expect(image.width / image.height).toBeCloseTo(0.5, 2)
    expect(image.height).toBeCloseTo(place().height, 0)
    const [edge, middle, corner] = [
      ...document.querySelectorAll('[data-slot=point]'),
    ].map((point) => {
      const { x, y, width, height } = point.getBoundingClientRect()
      return [x + width / 2 - image.x, y + height / 2 - image.y]
    })
    // Whole at the edges, and where it is saved everywhere else.
    expect(edge?.[0]).toBeCloseTo(10, 0)
    expect(edge?.[1]).toBeCloseTo(image.height / 2, 0)
    expect(middle?.[0]).toBeCloseTo(image.width / 2, 0)
    expect(middle?.[1]).toBeCloseTo(image.height / 4, 0)
    expect(corner?.[0]).toBeCloseTo(image.width - 10, 0)
    expect(corner?.[1]).toBeCloseTo(image.height - 10, 0)
  })
})

describe('with a finger', () => {
  beforeEach(() => touchScreen(true))
  afterEach(() => touchScreen(false))

  it.each([260, 335])('every button is 44 px, in %i px', async (width) => {
    await page.viewport(width, 700)
    const { container } = await showPlugin(null, {}, async () => NEW_IMAGE)
    expect(matchMedia('(pointer: coarse)').matches).toBe(true)
    const check = () => {
      const all = [...document.querySelectorAll('button')]
      expect(all.length).toBeGreaterThan(1)
      for (const button of all) {
        const { width, height } = button.getBoundingClientRect()
        // The layout of Chrome counts in parts of 1/64 px.
        expect(
          Math.min(width, height),
          button.textContent,
        ).toBeGreaterThanOrEqual(43.98)
      }
      expect(document.documentElement.scrollWidth).toBe(width)
    }
    check()
    await chooseNew()
    check()
    await page.getByRole('button', { name: 'Remove points' }).click()
    // Storyblok makes the plugin's frame as high as its content.
    await page.viewport(width, Math.ceil(container.clientHeight))
    const undo = page.getByRole('button', { name: 'Undo' })
    await expect.element(undo).toBeVisible()
    check()
    // The notice covers nothing of the box.
    const notice = undo.element().closest('li')
    await vi.waitFor(() => {
      expect(notice).toHaveAttribute('data-mounted', 'true')
      expect(notice?.getAnimations()).toEqual([])
    })
    expect(notice?.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      boxOf('[data-slot=field]').bottom + 4,
    )
  })
})

it('has a hand on what can be pressed, and an arrow on what is disabled', async () => {
  await showPlugin(null, { view: 'grid' })
  const cursorOf = (name: string) =>
    getComputedStyle(page.getByRole('button', { name }).element()).cursor
  expect(cursorOf('Change image')).toBe('pointer')
  expect(cursorOf('Edit look')).toBe('default')
})

it('shows the focus of the question when the image is chosen with the keyboard', async () => {
  await showPlugin(null, {}, async () => NEW_IMAGE)
  const change = page.getByRole('button', { name: 'Change image' })
  while (document.activeElement !== change.element()) await userEvent.tab()
  await userEvent.keyboard('{Enter}')
  const question = page.getByRole('group')
  await expect.element(question).toHaveFocus()
  const { outlineStyle, outlineWidth, outlineOffset, outlineColor } =
    getComputedStyle(question.element())
  expect([outlineStyle, outlineWidth]).toEqual(['solid', '2px'])
  // The box would cut it outside.
  expect(outlineOffset).toBe('-2px')
  // As the one of a button.
  await userEvent.tab()
  const cancel = page.getByRole('button', { name: 'Cancel' })
  await expect.element(cancel).toHaveFocus()
  expect(outlineColor).toBe(getComputedStyle(cancel.element()).outlineColor)
})

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  const EMPTY = { format: 1, ...DEMO_LOOK, products: [], points: [] }
  it.each<[string, unknown, Record<string, string>]>([
    ['with points', null, {}],
    ['in QA, with too many', null, { environment: 'qa', max: '1' }],
    ['without products', EMPTY, {}],
    ['with a wrong option', null, { view: 'grid' }],
    ['with a broken image', { format: 1, ...BROKEN }, {}],
    ['with data that can’t be read', { format: 1 }, {}],
  ])('has no problem that axe finds, %s', async (_, content, options) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const { container } = await showPlugin(content, options)
    await isLoaded()
    const { violations } = await axe.run(container)
    expect(violations).toEqual([])
  })

  it('has no problem that axe finds, while it asks about the points', async () => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const { container } = await showPlugin(null, {}, async () => NEW_IMAGE)
    await chooseNew()
    const { violations } = await axe.run(container)
    expect(violations).toEqual([])
  })
})

// The texts that were measured are the ones that the field can have.
it('measures the longest texts', () => {
  expect(missingText(20, limitOf(120, 'product', { max: 100 }))).toMatch(
    /^Remove 20\. 20 missing/,
  )
})
