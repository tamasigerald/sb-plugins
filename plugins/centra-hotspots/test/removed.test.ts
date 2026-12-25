import { describe, expect, it } from 'vitest'
import {
  type Look,
  makePoint,
  movePoint,
  moveToPoint,
  removeFromLook,
  removeFromPoint,
  removePoint,
} from '../src/look'
import {
  pointToRemove,
  productToRemove,
  putBack,
  type Removed,
  wholeOf,
} from '../src/removed'

const LOOK: Look = {
  view: 'points',
  image: { id: 9, filename: 'https://a.storyblok.com/f/1/12x8/a/table.jpg' },
  products: [{ id: 101 }, { id: 102, name: 'Table' }, { id: 103 }],
  points: [
    { x: 10, y: 10, products: [102, 101, 103] },
    { x: 20, y: 20, products: [102] },
    { x: 30, y: 30, products: [103] },
  ],
}
const idsOf = ({ products }: Look) => products.map(({ id }) => id)

type Step = (look: Look, whole: Look) => [Look, Removed]

/** Each one is removed after the others, as an editor does. */
const remove = (look: Look, steps: Step[]) =>
  steps.reduce<{ look: Look; removed: Removed[] }>(
    ({ look, removed }, step) => {
      const [next, what] = step(look, wholeOf(look, removed))
      return { look: next, removed: [...removed, what] }
    },
    { look, removed: [] },
  )
const fromLook =
  (id: number): Step =>
  (look, whole) => [
    removeFromLook(look, id),
    productToRemove(look, whole, id, `Product ${id}`),
  ]
const fromPoint =
  (point: number, id: number): Step =>
  (look, whole) => [
    removeFromPoint(look, point, id),
    productToRemove(look, whole, id, `Product ${id}`, { point }),
  ]
const point =
  (index: number): Step =>
  (look, whole) => [removePoint(look, index), pointToRemove(look, whole, index)]

describe('one that is removed and comes back', () => {
  it.each([
    ['a product of the look, with its copy and its points', fromLook(102)],
    ['a product of a point', fromPoint(0, 101)],
    ['the only product of a point', fromPoint(1, 102)],
    ['a point', point(1)],
  ])('is as it was: %s', (_, step) => {
    const { look, removed } = remove(LOOK, [step])
    expect(look).not.toEqual(LOOK)
    expect(putBack(look, removed[0] as Removed)).toEqual(LOOK)
  })
})

describe('several that are removed', () => {
  it('come back in the opposite order', () => {
    const { look, removed } = remove(LOOK, [
      fromLook(101),
      fromPoint(0, 102),
      fromLook(103),
    ])
    expect(look.points).toEqual([{ x: 20, y: 20, products: [102] }])
    expect(wholeOf(look, removed)).toEqual(LOOK)
  })

  it('come back in the same order too, also when their point had gone', () => {
    const { look, removed } = remove(LOOK, [
      fromPoint(0, 102),
      fromPoint(0, 101),
      fromPoint(0, 103),
    ])
    expect(look.points).toHaveLength(2)
    const back = removed.reduce<Look>(
      (now, one) => putBack(now, one) ?? now,
      look,
    )
    expect(back.points[0]).toMatchObject({ x: 10, y: 10 })
    expect(back.points[0]?.products.toSorted()).toEqual([101, 102, 103])
  })
})

describe('when the look has changed since', () => {
  const taken = productToRemove(LOOK, LOOK, 101, 'Chair', { point: 0 })
  const without = removeFromPoint(LOOK, 0, 101)

  it('a product goes back to its point, wherever it is now', () => {
    const moved = movePoint(without, 0, { x: 77, y: 7 })
    expect(putBack(moved, taken)?.points[0]).toEqual({
      x: 77,
      y: 7,
      products: [102, 101, 103],
    })
  })

  it('a product that left the look can’t go back to a point', () => {
    expect(putBack(removeFromLook(without, 101), taken)).toBeUndefined()
  })

  it('a product that is in the look again has nowhere to go back to', () => {
    const gone = productToRemove(LOOK, LOOK, 101, 'Chair')
    expect(putBack(LOOK, gone)).toBeUndefined()
  })

  it('a point comes back with the products that are still in the look', () => {
    const one = pointToRemove(LOOK, LOOK, 0)
    const look = removeFromLook(removePoint(LOOK, 0), 101)
    expect(putBack(look, one)?.points[0]?.products).toEqual([102, 103])
    expect(putBack({ ...look, products: [], points: [] }, one)).toBeUndefined()
  })
})

describe('a product that is dragged out of a point', () => {
  it('leaves only that point, and comes back from the new one', () => {
    const next = moveToPoint(LOOK, 1, 102, { x: 50, y: 50 })
    expect(next.points).toEqual([
      LOOK.points[0],
      LOOK.points[2],
      { x: 50, y: 50, products: [102] },
    ])
    const what = productToRemove(LOOK, LOOK, 102, 'Table', {
      point: 1,
      to: { x: 50, y: 50, number: 3 },
    })
    expect(putBack(next, what)).toEqual(LOOK)
  })

  it('comes back from a point that was there', () => {
    const next = moveToPoint(LOOK, 1, 102, 2)
    expect(next.points[1]).toEqual({ x: 30, y: 30, products: [103, 102] })
    const what = productToRemove(LOOK, LOOK, 102, 'Table', {
      point: 1,
      to: { x: 30, y: 30, number: 2 },
    })
    expect(putBack(next, what)).toEqual(LOOK)
  })
})

it('the order of the look comes back between the ones that are there now', () => {
  const what = productToRemove(LOOK, LOOK, 102, 'Table')
  const look = makePoint(removeFromLook(LOOK, 102), { x: 1, y: 1 }, 104)
  const back = putBack(look, what) as Look
  expect(idsOf(back)).toEqual([101, 102, 103, 104])
})
