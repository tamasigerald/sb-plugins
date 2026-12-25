import { act, renderHook } from '@testing-library/react'
import { leave, leavePlace, previousPage } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLook } from '../src/use-look'
import { LOOK } from './open'

vi.mock('ui/lib/toast', () => ({
  FIELD_NOTICE: {},
  toast: Object.assign(vi.fn(), { dismiss: vi.fn() }),
}))
const notices = () => vi.mocked(toast).mock.calls

beforeEach(() => {
  vi.mocked(toast).mockClear()
})

const UNPLACED = { ...LOOK, points: [] }
/** What the field has, which is without the format. */
const { format, ...after } = UNPLACED

/** The page that opens after one that left an undo of the points. */
const openAfter = (removed: unknown) => {
  leavePlace('modal')
  leave('undo', { after, removed })
  const saved: unknown[] = []
  const { result } = renderHook(() =>
    useLook({
      content: UNPLACED,
      language: 'default',
      isDemo: false,
      isInModal: false,
      setContent: async (next) => saved.push(next),
      withCopies: (products) => products,
    }),
  )
  return { page: result, saved }
}
/** The modal with a look, and its changes. */
const openWithLook = (content: unknown) => {
  const saved: unknown[] = []
  const { result } = renderHook(() =>
    useLook({
      content,
      language: 'default',
      isDemo: false,
      isInModal: true,
      setContent: async (next) => saved.push(next),
      withCopies: (products) => products,
    }),
  )
  return { page: result, saved }
}
const removed = (changes: object = {}) => ({
  points: LOOK.points,
  until: Date.now() + 3000,
  ...changes,
})

describe('the page before', () => {
  it('leaves its undo of the points', () => {
    const { page, saved } = openAfter([removed()])
    expect(page.current.hasNotices).toBe(true)
    expect(notices()[0]?.[0]).toBe('2 points removed')
    const action = notices()[0]?.[1]?.action as unknown as {
      onClick: () => void
    }
    act(() => action.onClick())
    expect(saved).toEqual([LOOK])
  })

  // Every plugin of the space can write there.
  it.each<[string, unknown]>([
    ['no points', undefined],
    ['points that aren’t a list', { x: 1, y: 1, products: [101] }],
    ['a point that isn’t one', [null]],
    ['a position out of the image', [{ x: 101, y: 40, products: [101] }]],
    ['a position that isn’t a number', [{ x: 50, y: '40', products: [101] }]],
    ['a point without a list of products', [{ x: 70, y: 40, products: 101 }]],
    ['an ID that can’t exist', [{ x: 70, y: 40, products: [0] }]],
    [
      'one wrong point among others',
      [...LOOK.points, { x: -1, y: 40, products: [101] }],
    ],
  ])('can’t leave %s', (_, points) => {
    const { page } = openAfter([removed({ points })])
    expect(page.current.hasNotices).toBe(false)
    expect(notices()).toEqual([])
  })
})

describe('a product or a point that the page before removed', () => {
  const PLACE = { x: 24.5, y: 61 }
  const FROM = { ...PLACE, others: [], before: [], after: [] }
  const PRODUCT = {
    id: 101,
    name: 'Chair',
    before: [],
    from: [FROM],
    number: 1,
  }
  const POINT = { point: { ...PLACE, products: [101] }, number: 1, after: [] }

  /** Without the key, as JSON leaves it. */
  const openWith = (what: object) => {
    const { points: _, ...rest } = removed(what)
    return openAfter([rest])
  }

  it.each([
    ['a product of a point', PRODUCT, 'Chair removed from point 1'],
    [
      'a product that was moved',
      { ...PRODUCT, to: { x: 1, y: 1, number: 2 } },
      'Chair moved to point 2',
    ],
    ['a point', POINT, 'Point 1 removed'],
  ])('can come back: %s', (_, what, text) => {
    const { saved } = openWith(what)
    expect(notices()[0]?.[0]).toBe(text)
    const action = notices()[0]?.[1]?.action as unknown as {
      onClick: () => void
    }
    act(() => action.onClick())
    expect(saved).toEqual([
      { ...UNPLACED, points: [{ ...PLACE, products: [101] }] },
    ])
  })

  it.each<[string, object]>([
    ['a product without an ID', { ...PRODUCT, id: '101' }],
    ['a product without a name', { ...PRODUCT, name: { text: 'Chair' } }],
    ['IDs before it that can’t exist', { ...PRODUCT, before: [-1] }],
    ['no points that it left', { ...PRODUCT, from: undefined }],
    ['a point out of the image', { ...PRODUCT, from: [{ ...FROM, x: 101 }] }],
    [
      'others that aren’t IDs',
      { ...PRODUCT, from: [{ ...FROM, others: ['1'] }] },
    ],
    [
      'places that aren’t one',
      { ...PRODUCT, from: [{ ...FROM, after: [{}] }] },
    ],
    [
      'IDs before it in a point that can’t exist',
      { ...PRODUCT, from: [{ ...FROM, before: ['1'] }] },
    ],
    ['a number that isn’t one', { ...PRODUCT, number: '<b>1</b>' }],
    ['a number before the first', { ...PRODUCT, number: -1 }],
    ['half a number', { ...PRODUCT, number: 1.5 }],
    [
      'a point to go back from outside the image',
      { ...PRODUCT, to: { x: 1, y: 101, number: 2 } },
    ],
    [
      'one whose number isn’t one',
      { ...PRODUCT, to: { x: 1, y: 1, number: '<b>2</b>' } },
    ],
    [
      'neither a number nor what the story had',
      { ...PRODUCT, number: undefined },
    ],
    ['a copy of another product', { ...PRODUCT, item: { id: 102 } }],
    ['a copy that isn’t one', { ...PRODUCT, item: 101 }],
    ['a point to go back from that isn’t one', { ...PRODUCT, to: { x: 1 } }],
    ['one without its number', { ...PRODUCT, to: { x: 1, y: 1 } }],
    ['a point without products', { ...POINT, point: PLACE }],
    ['a point without its number', { ...POINT, number: undefined }],
    ['a point without the ones before it', { ...POINT, after: 3 }],
  ])('can’t be %s', (_, what) => {
    const { page } = openWith(what)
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
