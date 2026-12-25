import { act, renderHook } from '@testing-library/react'
import { leave, leavePlace } from 'ui/lib/previous-page'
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
