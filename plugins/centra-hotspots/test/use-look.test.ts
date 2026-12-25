import { act, renderHook } from '@testing-library/react'
import { leave, leavePlace, previousPage } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLook } from '../src/use-look'
import { heard, LOOK } from './open'

vi.mock('ui/lib/toast', () => ({
  FIELD_NOTICE: {},
  toast: Object.assign(vi.fn(), { dismiss: vi.fn() }),
}))
const notices = () => vi.mocked(toast).mock.calls

beforeEach(() => {
  vi.mocked(toast).mockClear()
})

/** What the page before knew: the two points of the look, which it removed. */
const { format, ...UNPLACED } = { ...LOOK, points: [] }
const [ONE, TWO] = [
  {
    x: 24.5,
    y: 61,
    key: 0.1,
    products: [
      { id: 102, key: 0.2, isOut: true },
      { id: 101, key: 0.3, isOut: true },
    ],
  },
  {
    x: 70,
    y: 40,
    key: 0.4,
    products: [{ id: 101, key: 0.5, isOut: true }],
  },
]
const AFTER = { ...UNPLACED, points: [ONE, TWO], gone: [] as unknown }
const REMOVED = { out: [0.2, 0.3, 0.5], points: 2 }

/** The page that opens after one that left an undo. */
const openAfter = (after: object, what: object) => {
  leavePlace('modal')
  leave('undo', { after, removed: [{ until: Date.now() + 3000, ...what }] })
  const saved: unknown[] = []
  const { result } = renderHook(() =>
    useLook({
      content: { format, ...UNPLACED },
      language: 'default',
      isDemo: false,
      isInModal: false,
      setContent: async (next) => saved.push(next),
      withCopies: (products) => products,
    }),
  )
  return { page: result, saved }
}
/** The modal, or the field, with a look and its changes. */
const openWithLook = (content: unknown, isInModal = true) => {
  const saved: unknown[] = []
  const { result, unmount } = renderHook(() =>
    useLook({
      content,
      language: 'default',
      isDemo: false,
      isInModal,
      setContent: async (next) => saved.push(next),
      withCopies: (products) => products,
    }),
  )
  return { page: result, saved, unmount }
}
const pressUndo = () => {
  const action = notices()[0]?.[1]?.action as unknown as {
    onClick: () => void
  }
  act(() => action.onClick())
}

describe('what the page before removed', () => {
  it.each([
    ['the points', AFTER, REMOVED, '2 points removed', LOOK.points],
    [
      'a point',
      AFTER,
      { out: [0.5], point: 2 },
      'Point 2 removed',
      [LOOK.points[1]],
    ],
    [
      'a product of a point',
      AFTER,
      { out: [0.3], name: 'Chair', point: 1 },
      'Chair removed from point 1',
      [{ x: 24.5, y: 61, products: [101] }],
    ],
    [
      'a product that was moved',
      AFTER,
      { out: [0.5], name: 'Chair', point: 2, to: 1 },
      'Chair moved to point 1',
      [LOOK.points[1]],
    ],
  ])('can come back: %s', (_, after, what, text, points) => {
    const { page, saved } = openAfter(after, what)
    expect(page.current.hasNotices).toBe(true)
    expect(notices()[0]?.[0]).toBe(text)
    pressUndo()
    expect(saved).toEqual([{ ...LOOK, points }])
  })

  const withPoint = (changes: object) => ({
    ...AFTER,
    points: [ONE, { ...TWO, ...changes }],
  })
  const withPlaced = (changes: object) =>
    withPoint({ products: [{ ...TWO?.products[0], ...changes }] })

  // Every plugin of the space can write there.
  it.each<[string, object]>([
    ['no points', { ...AFTER, points: undefined }],
    ['points that aren’t a list', { ...AFTER, points: ONE }],
    ['a point that isn’t one', { ...AFTER, points: [ONE, null] }],
    ['a position out of the image', withPoint({ x: 101 })],
    ['a position before the image', withPoint({ x: -1 })],
    ['a position that isn’t a number', withPoint({ y: '40' })],
    ['a point without a key', withPoint({ key: undefined })],
    ['a point whose key isn’t a number', withPoint({ key: '1' })],
    ['a point with the key of another', withPoint({ key: ONE?.key })],
    ['a point without a list of products', withPoint({ products: 101 })],
    ['a product that isn’t one', withPoint({ products: [101] })],
    ['an ID that can’t exist', withPlaced({ id: 0 })],
    ['a product without a key', withPlaced({ key: undefined })],
    ['a product whose key isn’t a number', withPlaced({ key: '0.5' })],
    ['a product with the key of another', withPlaced({ key: 0.2 })],
    ['a product that may be out', withPlaced({ isOut: 'yes' })],
    ['a product from what isn’t a key', withPlaced({ from: '0.2' })],
    ['a product that isn’t in the look', withPlaced({ id: 999 })],
    ['products of the look that aren’t', { ...AFTER, products: [101] }],
    ['no list of what is gone', { ...AFTER, gone: undefined }],
    ['what is gone without an ID', { ...AFTER, gone: ['101'] }],
    ['another look than the one of the story', { ...AFTER, gone: [101] }],
  ])('can’t come back to %s', (_, after) => {
    const { page } = openAfter(after, REMOVED)
    expect(page.current.hasNotices).toBe(false)
    expect(notices()).toEqual([])
    expect(page.current.saved).toEqual(UNPLACED)
  })

  const CHAIR = { out: [0.5], name: 'Chair', point: 2, to: 1 }
  it.each<[string, object]>([
    ['nothing that it took', { ...CHAIR, out: undefined }],
    ['what isn’t a key', { ...CHAIR, out: [0.5, '0.3'] }],
    ['a product without an ID', { ...CHAIR, gone: '101' }],
    ['a name that isn’t a text', { ...CHAIR, name: { text: 'Chair' } }],
    ['an empty name', { out: [0.5], name: '' }],
    ['a number that isn’t one', { ...CHAIR, point: '<b>1</b>' }],
    ['a number before the first', { ...CHAIR, point: -1 }],
    ['half a number', { ...CHAIR, to: 1.5 }],
    ['a count that isn’t one', { ...REMOVED, points: '2' }],
    ['nothing for its notice', { out: [0.5] }],
  ])('can’t be %s', (_, what) => {
    const { page } = openAfter(AFTER, what)
    expect(page.current.hasNotices).toBe(false)
    expect(notices()).toEqual([])
  })
})

describe('what is removed in the modal', () => {
  it('can come back in the field, however long ago the modal opened', () => {
    leavePlace('opening')
    const { page } = openWithLook(LOOK)
    act(() => page.current.removePoint(0))
    expect(previousPage()?.place).toBe('modal')
  })

  it('has a notice for each point that a product or the bin left', () => {
    const { page } = openWithLook(LOOK)
    act(() => page.current.removeFromPoint(0, 101, 'Chair'))
    act(() => page.current.removeFromPoint(1, 101, 'Chair'))
    act(() => page.current.removePoint(0))
    const ids = notices().map(([, options]) => options?.id)
    expect(new Set(ids).size).toBe(3)
    vi.mocked(toast).mockClear()
    const other = openWithLook(LOOK)
    act(() => other.page.current.removePoint(1))
    act(() => other.page.current.removePoint(0))
    const [one, two] = notices().map(([, options]) => options?.id)
    expect(one).not.toBe(two)
  })
})

describe('two points in the same place', () => {
  const CORNER = { x: 100, y: 0 }
  const [ONE, TWO, THREE] = [
    { x: 10, y: 10, products: [101, 102] },
    { ...CORNER, products: [501] },
    { ...CORNER, products: [102] },
  ] as const
  const TWINS = { ...LOOK, points: [ONE, TWO, THREE] }
  type Undo = { action: { onClick: () => void }; id: unknown }
  const undoOf = (text: string) =>
    notices().find(([said]) => said === text)?.[1] as unknown as Undo

  it('can both be removed, and each one comes back', () => {
    const { page, saved } = openWithLook(TWINS)
    act(() => page.current.removePoint(2))
    act(() => page.current.removePoint(1))
    const [two, three] = [undoOf('Point 2 removed'), undoOf('Point 3 removed')]
    expect(two.id).not.toBe(three.id)
    act(() => two.action.onClick())
    expect(saved.at(-1)).toEqual({ ...TWINS, points: [ONE, TWO] })
    act(() => three.action.onClick())
    expect(saved.at(-1)).toEqual(TWINS)
  })

  it('can both lose the same product, and each one gets it back', () => {
    const points = [TWO, THREE].map((one) => ({ ...one, products: [101, 102] }))
    const { page, saved } = openWithLook({ ...LOOK, points })
    act(() => page.current.removeFromPoint(0, 101, 'Chair'))
    act(() => page.current.removeFromPoint(1, 101, 'Chair'))
    const [one, two] = notices().map(([, options]) => options?.id)
    expect(one).not.toBe(two)
    act(() => undoOf('Chair removed from point 2').action.onClick())
    expect(saved.at(-1)).toEqual({
      ...LOOK,
      points: [{ ...CORNER, products: [102] }, points[1]],
    })
  })

  it.each([
    ['the first', 1, 'Chair moved to point 2'],
    ['the second', 2, 'Chair moved to point 3'],
    ['a new one there', { ...CORNER }, 'Chair moved to point 4'],
  ])('are told apart when a product is dragged to %s', (_, to, text) => {
    const { page, saved } = openWithLook(TWINS)
    act(() => page.current.moveToPoint(0, 101, 'Chair', to))
    expect(notices()[0]?.[0]).toBe(text)
    act(() => undoOf(text).action.onClick())
    expect(saved.at(-1)).toEqual(TWINS)
  })

  it('has the number that is left when its own point goes away', () => {
    const points = [{ ...ONE, products: [101] }, TWO, THREE]
    const { page } = openWithLook({ ...LOOK, points })
    act(() => page.current.moveToPoint(0, 101, 'Chair', 2))
    expect(notices()[0]?.[0]).toBe('Chair moved to point 2')
  })
})

it('a point that moves in the next page still gets its product back', () => {
  leavePlace('opening')
  const points = [
    { x: 10, y: 10, products: [102] },
    { x: 20, y: 20, products: [101, 102] },
  ]
  const modal = openWithLook({ ...LOOK, points })
  act(() => modal.page.current.removeFromPoint(1, 101, 'Chair'))
  modal.unmount()
  vi.mocked(toast).mockClear()

  const { page, saved } = openWithLook(modal.saved.at(-1))
  expect(notices()[0]?.[0]).toBe('Chair removed from point 2')
  act(() => page.current.movePoint(1, { x: 90, y: 90 }))
  pressUndo()
  expect(saved.at(-1)).toEqual({
    ...LOOK,
    points: [points[0], { x: 90, y: 90, products: [101, 102] }],
  })
})

it('a point that moves and goes is made again where it was at the end', () => {
  const points = [{ x: 20, y: 20, products: [101, 102] }]
  const { page, saved } = openWithLook({ ...LOOK, points })
  act(() => page.current.removeFromPoint(0, 101, 'Chair'))
  act(() => page.current.movePoint(0, { x: 90, y: 90 }))
  act(() => page.current.removePoint(0))
  pressUndo()
  expect(saved.at(-1)).toEqual({
    ...LOOK,
    points: [{ x: 90, y: 90, products: [101] }],
  })
})

it('an image never takes the place of a look that can’t be read', () => {
  const { page, saved } = openWithLook({ format: 1 })
  act(() => page.current.setImage(LOOK.image, 'keep'))
  act(() => page.current.setImage(LOOK.image, 'remove'))
  expect(saved).toEqual([])
})

it('the points that go away in the field aren’t from the modal', () => {
  sessionStorage.clear()
  const { page } = openWithLook(LOOK, false)
  act(() => page.current.setImage(LOOK.image, 'remove'))
  expect(notices()[0]?.[0]).toBe('2 points removed')
  expect(previousPage()).toBeUndefined()
})

it.each([
  ['before the first image', null],
  ['that can’t be read', { format: 1 }],
])('nothing of a look %s can be changed', (_, content) => {
  const { page, saved } = openWithLook(content)
  act(() => {
    page.current.add(101)
    page.current.remove(101, 'Chair')
  })
  expect(saved).toEqual([])
  expect(notices()).toEqual([])
})

it('a product is back in the number that its point has now', async () => {
  const { page } = openWithLook(LOOK)
  act(() => page.current.removeFromPoint(1, 101, 'Chair'))
  act(() => page.current.addToPoint(0, 501))
  act(() => page.current.removePoint(0))
  pressUndo()
  await heard('Chair is back in point 1')
})

describe('the points that another image removed', () => {
  const undoOf = (text: string) =>
    act(() => {
      const notice = notices().find(([said]) => said === text)
      const { onClick } = Object(notice?.[1]?.action)
      onClick()
    })

  it('all come back, also with a product that left the look since', async () => {
    const points = [
      { x: 10, y: 10, products: [101] },
      { x: 20, y: 20, products: [102] },
    ]
    const { page, saved } = openWithLook({ ...LOOK, points })
    act(() => page.current.setImage(LOOK.image, 'remove'))
    act(() => page.current.remove(101, 'Chair'))
    undoOf('2 points removed')
    await heard('2 points are back')
    expect(saved.at(-1)).toEqual({ ...LOOK, points })
  })

  it('are counted without the one that the undo of a drag took', async () => {
    const { page, saved } = openWithLook(LOOK)
    act(() => page.current.moveToPoint(0, 101, 'Chair', { x: 5, y: 5 }))
    act(() => page.current.setImage(LOOK.image, 'remove'))
    undoOf('Chair moved to point 3')
    undoOf('3 points removed')
    await heard('2 points are back')
    expect(saved.at(-1)).toEqual(LOOK)
  })
})
