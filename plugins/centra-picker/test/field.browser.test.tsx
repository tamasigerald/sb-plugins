import axe from 'axe-core'
import { PROXY_PROBLEMS } from 'ui/lib/proxy'
import { toast } from 'ui/lib/toast'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Field } from '../src/field'
import { limitOf } from '../src/limits'
import { Plugin } from '../src/plugin'
import { nothingText, otherTypeText } from '../src/proxy'
import type { Row } from '../src/rows'
import { type ItemType, TYPES } from '../src/types'
import '../src/style.css'

const [CHAIR, TABLE, SHIRT] = [4107, 4205, 4803] as const
/** It takes two lines, also in the widest field. */
const THROW = 4702
const LIMITS = [
  limitOf(1, 'collection', { min: 3 }),
  limitOf(20_000, 'collection', { max: 10_000 }),
]
const ERRORS = [
  ...Object.values(PROXY_PROBLEMS),
  nothingText(['collection']),
  nothingText(['brand', 'collection']),
]

const setContent = vi.fn(() => new Promise<never>(() => {}))
/** The plugin in demo mode, without its modal. */
const showPlugin = (
  type: ItemType,
  ids: number[],
  options: Record<string, string> = {},
) =>
  render(
    <Plugin
      data={{
        content: { format: 1, type, items: ids.map((id) => ({ id })) },
        isModalOpen: false,
        options: { proxyUrl: 'demo', updates: 'off', ...options },
        storyId: 1,
        storyLang: 'default',
        token: '',
      }}
      actions={{
        setContent,
        setModalOpen: vi.fn(),
        requestUserContext: vi.fn(),
      }}
    />,
  )
const NOTHING = () => {}
const showField = (
  width: number,
  props: Partial<React.ComponentProps<typeof Field>>,
) =>
  render(
    <div style={{ width }}>
      <Field
        offered={['product']}
        hasPrice={false}
        isLoading={false}
        hasNotices={false}
        isQa={false}
        isTrying={false}
        onRetry={NOTHING}
        onOpen={NOTHING}
        onReorder={NOTHING}
        onRemove={NOTHING}
        {...props}
      />
    </div>,
  )

const rows = () => [
  ...document.querySelectorAll<HTMLElement>('[data-slot=sortable-item]'),
]
const handle = (name: string) =>
  page.getByRole('button', { name: new RegExp(`^Move ${name}`) })
const order = () =>
  rows().map((row) => row.querySelector('p')?.textContent?.split(' ').at(-1))
const isReady = (name: string) =>
  // The drag library adds this one frame after the list.
  expect.element(handle(name)).toHaveAttribute('aria-describedby')

const send = (method: string, params: object) =>
  cdp().send(method as 'Input.dispatchMouseEvent', params as never)
const touchScreen = (enabled: boolean) =>
  send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: 1 })

beforeEach(async () => {
  setContent.mockClear()
  await page.viewport(335, 700)
  document.documentElement.lang = 'en'
  document.documentElement.classList.add('in-field')
  await document.fonts.load('14px "Roboto Variable"')
})
afterEach(async () => {
  document.documentElement.classList.remove('dark')
  toast.dismiss()
  await userEvent.keyboard('{Escape}')
})

describe('ordering', () => {
  const mouse = (type: string, at: object) =>
    send('Input.dispatchMouseEvent', {
      type,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
      ...at,
    })
  const finger = (type: string, ...touchPoints: object[]) =>
    send('Input.dispatchTouchEvent', { type, touchPoints })
  const middleOf = (name: string) => {
    const box = handle(name).element().getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  beforeEach(async () => {
    await showPlugin('product', [CHAIR, TABLE, SHIRT])
    await isReady('Everyday')
  })

  it.each([
    [
      'the pointer',
      (at: object) => mouse('mousePressed', at),
      (at: object) => mouse('mouseMoved', at),
      (at: object) => mouse('mouseReleased', at),
    ],
    [
      'a finger',
      (at: object) => finger('touchStart', at),
      (at: object) => finger('touchMove', at),
      () => finger('touchEnd'),
    ],
  ])(
    'moves an item with %s, and saves once',
    async (_, press, move, release) => {
      const { x, y } = middleOf('Everyday')
      const to = middleOf('Alder dining').y - 10
      await press({ x, y })
      for (let step = 1; step <= 10; step++) {
        await move({ x, y: y + ((to - y) * step) / 10 })
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
      await expect
        .element(handle('Everyday'))
        .toHaveAccessibleName('Move Everyday T-shirt, Ink, position 1 of 3')
      expect(setContent).not.toHaveBeenCalled()
      await release({ x, y: to })
      await vi.waitFor(() =>
        expect(order()).toEqual(['T-shirt', 'chair', 'table']),
      )
      expect(setContent).toHaveBeenCalledExactlyOnceWith({
        format: 1,
        type: 'product',
        items: [{ id: SHIRT }, { id: CHAIR }, { id: TABLE }],
      })
    },
  )

  it('moves an item with the keyboard, says where it is and keeps the focus', async () => {
    ;(handle('Alder dining').element() as HTMLElement).focus()
    for (const [key, said] of [
      [' ', 'Alder dining chair, Sky picked up, position 1 of 3.'],
      ['{ArrowDown}', 'Now position 2 of 3.'],
      ['{ArrowDown}', 'Now position 3 of 3.'],
      [' ', 'Dropped at position 3 of 3.'],
    ] as const) {
      await userEvent.keyboard(key)
      await expect.element(page.getByText(said)).toBeInTheDocument()
    }
    await vi.waitFor(() =>
      expect(order()).toEqual(['table', 'T-shirt', 'chair']),
    )
    expect(setContent).toHaveBeenCalledExactlyOnceWith({
      format: 1,
      type: 'product',
      items: [{ id: TABLE }, { id: SHIRT }, { id: CHAIR }],
    })
    await expect
      .element(handle('Alder dining'))
      .toHaveAccessibleName('Move Alder dining chair, Sky, position 3 of 3')
    await expect.element(handle('Alder dining')).toHaveFocus()
  })

  it('leaves the order and the story as they were with Escape', async () => {
    ;(handle('Alder dining').element() as HTMLElement).focus()
    await userEvent.keyboard(' ')
    await expect.element(page.getByText(/picked up/)).toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(page.getByText(/^Now/)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByText(/^Cancelled/)).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(order()).toEqual(['chair', 'table', 'T-shirt']),
    )
    expect(setContent).not.toHaveBeenCalled()
  })
})

const shownItem = (name: string, more = {}) => ({
  name,
  label: name,
  detail: 'Moss, TH-1020',
  notSoldIn: [],
  copies: {},
  ...more,
})
const LONG_NAME =
  'Hand-knotted wool and recycled cotton throw with fringed edges, extra large'
const PATH =
  'Clothing / Made to last / Organic cotton / T-shirts with a boxy fit'
const withData = (...items: Row['item'][]): Row[] =>
  items.map((item, index) => ({
    id: index + 1,
    saved: { id: index + 1 },
    item,
  }))

// Storyblok's column is 300 to 450 px wide, with 20 px at each side.
describe.each([260, 289, 305, 335, 410])('in %i px', (width) => {
  it.each<[string, Partial<React.ComponentProps<typeof Field>>, Row['item'][]]>(
    [
      [
        'products',
        { type: 'product' },
        [shownItem('Chair'), shownItem(LONG_NAME), null],
      ],
      [
        'products with a price, in QA',
        { type: 'product', hasPrice: true, isQa: true },
        [
          shownItem('Chair', { price: '€89.00' }),
          shownItem(LONG_NAME, { price: '€1,089.00' }),
          null,
        ],
      ],
      [
        'categories',
        { type: 'category' },
        [
          shownItem('Clothing', { detail: undefined }),
          shownItem(PATH, { detail: undefined }),
          null,
        ],
      ],
    ],
  )(
    'nothing moves when the data of %s arrives, or doesn’t',
    async (_, props, items) => {
      const placesOf = async (
        more: Partial<React.ComponentProps<typeof Field>>,
      ) => {
        const { container, unmount } = await showField(width, {
          ...props,
          ...more,
        })
        const places = [
          container.getBoundingClientRect().height,
          ...rows().map((row) => row.getBoundingClientRect().height),
        ]
        await unmount()
        return places
      }
      const unread = withData(undefined, undefined, undefined)
      const loading = await placesOf({ rows: unread, isLoading: true })
      expect(await placesOf({ rows: withData(...items) })).toEqual(loading)
      expect(await placesOf({ rows: withData(null, null, null) })).toEqual(
        loading,
      )
      for (const proxyProblem of ERRORS) {
        expect(await placesOf({ rows: unread, proxyProblem })).toEqual(loading)
      }
      const typeProblem = otherTypeText('collection')
      expect(await placesOf({ rows: unread, typeProblem })).toEqual(loading)
      for (const limit of LIMITS) {
        for (const rows of [items, items.slice(0, 2), [null, null, null]]) {
          const [, ...heights] = loading
          const { length } = rows
          const places = await placesOf({ rows: withData(...rows), limit })
          expect(places.slice(1)).toEqual(heights.slice(0, length))
          const others = heights
            .slice(length)
            .reduce((sum, one) => sum + one, 0)
          expect(places[0]).toBe(Number(loading[0]) - others)
        }
      }
    },
  )

  it.each([false, true])(
    'the empty field is as high with each text and error, in QA: %s',
    async (isQa) => {
      const heightOf = async (
        more: Partial<React.ComponentProps<typeof Field>>,
      ) => {
        const { container, unmount } = await showField(width, {
          rows: [],
          isQa,
          ...more,
        })
        const { height } = container.getBoundingClientRect()
        await unmount()
        return height
      }
      const usual = isQa && width < 305 ? 102 : 86
      const several = [...TYPES]
      const limit = limitOf(0, undefined, { min: 100 })
      const states: Partial<React.ComponentProps<typeof Field>>[] = [
        {},
        { limit: limitOf(0, 'collection', { min: 10_000 }) },
        { offered: several },
        { offered: several, limit },
        ...ERRORS.map((proxyProblem) => ({ offered: several, proxyProblem })),
      ]
      for (const state of states) {
        expect(await heightOf(state), JSON.stringify(state)).toBe(usual)
      }
    },
  )

  it('a notice covers nothing of the list', async () => {
    await page.viewport(width, 700)
    const { container } = await showPlugin('product', [CHAIR, THROW, TABLE])
    await page.getByRole('button', { name: /^Remove Hand-knotted/ }).click()
    // Storyblok makes the plugin's frame as high as its content.
    await page.viewport(width, Math.ceil(container.clientHeight))
    const undo = page.getByRole('button', { name: 'Undo' })
    await expect.element(undo).toBeVisible()
    const notice = undo.element().closest('li')
    // It comes from below, so it is measured once it has stopped.
    await vi.waitFor(() => {
      expect(notice).toHaveAttribute('data-mounted', 'true')
      expect(notice?.getAnimations()).toEqual([])
    })
    const last = rows().at(-1)?.getBoundingClientRect().bottom ?? 0
    const box = notice?.getBoundingClientRect()
    expect(box?.top).toBeGreaterThanOrEqual(last + 4)
    expect(box?.bottom).toBeLessThanOrEqual(innerHeight)
    await undo.click()
    await vi.waitFor(() => expect(rows()).toHaveLength(3))
  })
})

describe('the box', () => {
  const heights = () =>
    rows().map((row) => Math.round(row.getBoundingClientRect().height))
  const cornerOf = (element?: Element | null) =>
    element && getComputedStyle(element).borderBottomLeftRadius

  // The numbers are the ones of DESIGN.md.
  it.each<[string, ItemType, number, Record<string, string>, number]>([
    ['a product', 'product', CHAIR, {}, 69],
    ['a product with its price', 'product', CHAIR, { pricelist: '1' }, 93],
    ['a category', 'category', 11, { types: 'product,category' }, 61],
    [
      'a category of a field with prices',
      'category',
      11,
      { types: 'product,category', pricelist: '1' },
      61,
    ],
  ])('has rows as high as %s needs', async (_, type, id, options, height) => {
    await showPlugin(type, [id, 999], options)
    expect(heights()).toEqual([height, height])
  })

  it('is round at its end, and only there', async () => {
    const { container } = await showPlugin('product', [CHAIR])
    const button = () => container.querySelector('[data-slot=field] > button')
    expect(cornerOf(button())).toBe('0px')
    expect(cornerOf(rows()[0]?.parentElement)).toBe('8px')
    await page.getByRole('button', { name: /^Remove/ }).click()
    expect(cornerOf(button())).toBe('8px')
  })

  it('has an arrow over the handle of the only item', async () => {
    await showPlugin('product', [CHAIR, TABLE])
    const cursor = (name: string) =>
      getComputedStyle(handle(name).element()).cursor
    expect(cursor('Alder dining')).toBe('grab')
    await page.getByRole('button', { name: /^Remove Alder ext/ }).click()
    expect(cursor('Alder dining')).toBe('default')
  })

  it('has an arrow that says it opens, unless it only tries again', async () => {
    const chevron = () =>
      document.querySelector('[data-slot=field] > button > svg')
    const one = { type: 'product', rows: withData(shownItem('Chair')) } as const
    const { unmount } = await showField(335, {
      ...one,
      limit: LIMITS[0],
    })
    expect(chevron()).not.toBeNull()
    await unmount()
    await showField(335, { ...one, proxyProblem: PROXY_PROBLEMS.down })
    expect(chevron()).toBeNull()
  })
})

describe('with a finger', () => {
  beforeEach(() => touchScreen(true))
  afterEach(() => touchScreen(false))

  it.each([260, 335])('every button is 44 px, in %i px', async (width) => {
    await page.viewport(width, 700)
    const { container } = await showPlugin('product', [CHAIR, 999, TABLE])
    await isReady('Alder dining')
    expect(matchMedia('(pointer: coarse)').matches).toBe(true)
    await page.getByRole('button', { name: 'Remove Product 999' }).click()
    await expect.element(page.getByText('Product 999 removed')).toBeVisible()
    await page.viewport(width, Math.ceil(container.clientHeight))
    for (const button of document.querySelectorAll('button')) {
      const { width, height } = button.getBoundingClientRect()
      const name = button.getAttribute('aria-label') ?? button.textContent
      // The layout of Chrome counts in parts of 1/64 px.
      expect(Math.min(width, height), name ?? '').toBeGreaterThanOrEqual(43.98)
    }
    expect(document.documentElement.scrollWidth).toBe(width)
    const notice = page
      .getByRole('button', { name: 'Undo' })
      .element()
      .closest('li')
    await vi.waitFor(() => {
      expect(notice).toHaveAttribute('data-mounted', 'true')
      expect(notice?.getAnimations()).toEqual([])
    })
    expect(notice?.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      (rows().at(-1)?.getBoundingClientRect().bottom ?? 0) + 4,
    )
  })
})

it('shows the name in the middle of the row when the data didn’t arrive', async () => {
  await showField(335, {
    type: 'product',
    rows: withData(undefined),
    proxyProblem: PROXY_PROBLEMS.down,
  })
  const [row] = rows()
  const middleOf = (element?: Element | null) => {
    const { top = 0, height = 0 } = element?.getBoundingClientRect() ?? {}
    return top + height / 2
  }
  expect(
    Math.abs(middleOf(row?.querySelector('p')) - middleOf(row)),
  ).toBeLessThanOrEqual(1)
})

describe.each(['light', 'dark'])('in the %s theme', (theme) => {
  it.each<[string, ItemType, number[], Record<string, string>]>([
    ['with products', 'product', [CHAIR, TABLE, 504, 999], { pricelist: '1' }],
    ['with categories', 'category', [11, 15, 999], { types: 'category' }],
    ['with collections', 'collection', [2, 4], { types: 'collection' }],
    ['empty', 'product', [], { min: '2' }],
    ['with too many', 'brand', [1, 2, 3], { types: 'brand', max: '2' }],
    ['with a wrong option', 'product', [CHAIR], { types: 'shoes' }],
  ])('has no problem that axe finds, %s', async (_, type, ids, options) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    const { container } = await showPlugin(type, ids, options)
    if (ids.length > 0) {
      await vi.waitFor(() =>
        expect(container.querySelector('[aria-busy=true]')).toBeNull(),
      )
    }
    const { violations } = await axe.run(container)
    expect(violations).toEqual([])
  })
})
