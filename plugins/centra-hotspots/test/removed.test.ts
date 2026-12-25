// What each undo gives back, one example at a time. undo.test.ts tries them over
// generated sequences.
import { describe, expect, it } from 'vitest'
import {
  addToLook,
  addToPoint,
  type KeyedLook,
  type Look,
  makePoint,
  movePoint,
  moveToPoint,
  type NewPlace,
  orderLook,
  orderPoint,
  removeFromLook,
  removeFromPoint,
  removePoint,
  withImage,
} from '../src/look'
import {
  numbersNow,
  putBack,
  type Removed,
  shownOf,
  takenOf,
  wholeOf,
  withChange,
} from '../src/removed'

const LOOK: KeyedLook = {
  view: 'points',
  image: { id: 9, filename: 'https://a.storyblok.com/f/1/12x8/a/table.jpg' },
  products: [{ id: 101 }, { id: 102, name: 'Table' }, { id: 103 }],
  points: [
    { x: 10, y: 10, products: [102, 101, 103], key: 1 },
    { x: 20, y: 20, products: [102], key: 2 },
    { x: 30, y: 30, products: [103], key: 3 },
  ],
}
const FAR = { x: 90, y: 90 }

type Change = (look: Look) => Look
const fromLook =
  (id: number): Change =>
  (look) =>
    removeFromLook(look, id)
const fromPoint =
  (index: number, id: number): Change =>
  (look) =>
    removeFromPoint(look, index, id)
const point =
  (index: number): Change =>
  (look) =>
    removePoint(look, index)
const drag =
  (from: number, id: number, to: number | NewPlace): Change =>
  (look) =>
    moveToPoint(look, from, id, to)
const move =
  (index: number): Change =>
  (look) =>
    movePoint(look, index, FAR)

/** A look, and what can still come back to it. */
const edit = (look: Look) => {
  let whole = wholeOf(look)
  let removed: Removed[] = []
  const show = (next: typeof whole) => {
    whole = next
    // As the notices do: one that could only do nothing goes away.
    removed = removed.filter((one) => putBack(whole, one, removed))
  }
  const page = {
    look: () => shownOf(whole),
    points: () => shownOf(whole).points,
    change: (change: Change) => {
      show(withChange(whole, change))
      return page
    },
    /** Gives what undoes it. */
    remove: (change: Change): Removed => {
      const next = withChange(whole, change)
      const what = takenOf(whole, next)
      removed = [...removed, what]
      show(next)
      return what
    },
    canUndo: (what: Removed) => removed.includes(what),
    undo: (...all: Removed[]) => {
      for (const what of all) {
        const next = removed.includes(what) && putBack(whole, what, removed)
        if (!next) throw new Error('It can’t be undone')
        removed = removed.filter((one) => one !== what)
        show(next)
      }
      return page
    },
    numberOf: (what: Removed) => numbersNow(whole, what)[0],
  }
  return page
}
/** The look of `LOOK` with other products in its points. */
const pointsOf = (...products: number[][]): KeyedLook => ({
  ...LOOK,
  points: products.map((products, index) => ({
    x: 10 * index,
    y: 5,
    products,
    key: index + 1,
  })),
})

describe('one that is removed and comes back', () => {
  it.each([
    ['a product of the look, with its copy and its points', fromLook(102)],
    ['a product of a point', fromPoint(0, 101)],
    ['the only product of a point', fromPoint(1, 102)],
    ['a point', point(1)],
    ['a product that is dragged to another point', drag(0, 101, 1)],
    ['a product that is dragged to a new one', drag(0, 101, FAR)],
    ['the only product of a point, dragged', drag(1, 102, 2)],
    [
      'all the points, with another image',
      (look: Look) => withImage(look, LOOK.image, 'remove'),
    ],
  ])('is as it was: %s', (_, change) => {
    const page = edit(LOOK)
    const what = page.remove(change)
    expect(page.look()).not.toEqual(LOOK)
    expect(page.undo(what).look()).toEqual(LOOK)
  })
})

describe('two that come back in the order that they went', () => {
  it.each([
    [
      'a product that is dragged on from its new point',
      pointsOf([101, 102], [103]),
      drag(0, 101, { ...FAR, key: 9 }),
      drag(2, 101, 1),
    ],
    ['a point, and then its product', LOOK, point(0), fromLook(101)],
    ['a point, and then its only product', LOOK, point(1), fromLook(102)],
    [
      'the only product of a point, and then all of it',
      LOOK,
      fromPoint(1, 102),
      fromLook(102),
    ],
    [
      'the first product of a point, and then the point',
      pointsOf([103, 101]),
      fromPoint(0, 101),
      point(0),
    ],
    [
      'a dragged product, and then its new point',
      LOOK,
      drag(0, 101, 1),
      point(1),
    ],
    [
      'a dragged product, and then all of it',
      LOOK,
      drag(0, 101, 1),
      fromLook(101),
    ],
  ])('leave the look as it was: %s', (_, look, first, second) => {
    const page = edit(look)
    const [one, two] = [page.remove(first), page.remove(second)]
    page.undo(one)
    if (page.canUndo(two)) page.undo(two)
    expect(page.look()).toEqual(look)

    const other = edit(look)
    const back = [other.remove(first), other.remove(second)].reverse()
    expect(other.undo(...back).look()).toEqual(look)
  })
})

describe('the undo of the first drag of two', () => {
  const twice = () => {
    const page = edit(pointsOf([101, 102], [103], [102]))
    const first = page.remove(drag(0, 101, 1))
    const second = page.remove(drag(1, 101, 2))
    return { page, first, second }
  }

  it('leaves the product only in the point where it was', () => {
    const { page, first, second } = twice()
    expect(
      page
        .undo(first)
        .points()
        .map(({ products }) => products),
    ).toEqual([[101, 102], [103], [102]])
    // There is nothing left of it.
    expect(page.canUndo(second)).toBe(false)
  })

  it('leaves what was put by hand in the new point', () => {
    const page = edit(LOOK)
    const what = page.remove(drag(0, 101, { ...FAR, key: 9 }))
    page.change((look) => addToPoint(look, 3, 103)).undo(what)
    expect(page.points()).toEqual([
      ...LOOK.points,
      { ...FAR, products: [103], key: 9 },
    ])
  })
})

describe('a point whose products left the look after it', () => {
  it('comes back without them while another one is there', () => {
    const page = edit(LOOK)
    const [one] = [page.remove(point(0)), page.remove(fromLook(101))]
    expect(page.undo(one).points()[0]?.products).toEqual([102, 103])
  })

  it('brings them back when it had no other, with their other points', () => {
    const page = edit(LOOK)
    const one = page.remove(point(1))
    const table = page.remove(fromLook(102))
    expect(page.undo(one).look()).toEqual(LOOK)
    expect(page.canUndo(table)).toBe(false)
  })

  it('brings them back also when other points come back with it', () => {
    const page = edit(LOOK)
    const all = page.remove((look) => withImage(look, LOOK.image, 'remove'))
    const table = page.remove(fromLook(102))
    expect(page.undo(all).look()).toEqual(LOOK)
    expect(page.canUndo(table)).toBe(false)
  })

  it('brings back no other product that left the look', () => {
    const page = edit(LOOK)
    const [one] = [page.remove(point(1)), page.remove(fromLook(102))]
    const chair = page.remove(fromLook(101))
    expect(
      page
        .undo(one)
        .look()
        .products.map(({ id }) => id),
    ).toEqual([102, 103])
    expect(page.canUndo(chair)).toBe(true)
  })

  it('doesn’t get one that was added to the look again by hand', () => {
    const page = edit(LOOK)
    const [one] = [page.remove(point(0)), page.remove(fromLook(101))]
    page.undo(one).change((look) => addToLook(look, 101))
    expect(page.points()[0]?.products).toEqual([102, 103])
  })
})

describe('when the look has changed since', () => {
  it('a product goes back to its point, wherever it is now', () => {
    const page = edit(LOOK)
    const what = page.remove(fromPoint(0, 101))
    page.change(move(0)).undo(what)
    expect(page.points()[0]).toEqual({ ...LOOK.points[0], ...FAR })
  })

  it('and not to another point in its old place', () => {
    const page = edit(LOOK)
    const what = page.remove(fromPoint(0, 101))
    page.change(move(0)).change((look) => movePoint(look, 1, { x: 10, y: 10 }))
    expect(page.undo(what).points()).toEqual([
      { ...LOOK.points[0], ...FAR },
      { ...LOOK.points[1], x: 10, y: 10 },
      LOOK.points[2],
    ])
  })

  it('a point that moved and went is made again where it was at the end', () => {
    const page = edit(LOOK)
    const what = page.remove(fromPoint(0, 101))
    page.change(move(0)).remove(point(0))
    expect(page.undo(what).points()[0]).toEqual({
      ...LOOK.points[0],
      ...FAR,
      products: [101],
    })
  })

  it.each([
    ['a product of a point', fromPoint(0, 103), addToPoint],
    ['a product of the look', fromLook(103), addToLook],
  ])('%s that was added again by hand stays as it is', (_, change, add) => {
    const page = edit(LOOK)
    const what = page.remove(change)
    page.change((look) =>
      add === addToPoint ? addToPoint(look, 0, 103) : addToLook(look, 103),
    )
    expect(page.canUndo(what)).toBe(false)
  })

  it('a product that was added to its point again ends both of its undos', () => {
    const page = edit(LOOK)
    const both = [page.remove(fromPoint(0, 102)), page.remove(fromLook(102))]
    page.change((look) => addToPoint(look, 0, 102))
    expect(both.map(page.canUndo)).toEqual([false, false])
  })

  it('a product that was put there again keeps its place when the others come back', () => {
    const page = edit(LOOK)
    const product = page.remove(fromPoint(0, 103))
    const others = page.remove(point(0))
    page.undo(product).change((look) => addToPoint(look, 0, 102))
    expect(page.points()[0]?.products).toEqual([103, 102])
    expect(page.undo(others).points()[0]?.products).toEqual([101, 103, 102])
  })

  it('the undo of a drag takes nothing else that was added by hand', () => {
    const page = edit(pointsOf([101, 102], [103]))
    const what = page.remove(drag(0, 101, 1))
    page.change((look) => addToPoint(look, 0, 101)).undo(what)
    expect(page.points().map(({ products }) => products)).toEqual([
      [102, 101],
      [103],
    ])
  })

  it.each([
    ['another point', 2, [[101, 102], [103], [102, 101]]],
    ['the point where it was dragged to', 1, [[101, 102], [103, 101], [102]]],
  ])(
    'nor a product that left the look and was added to %s',
    (_, to, points) => {
      const page = edit(pointsOf([101, 102], [103], [102]))
      const what = page.remove(drag(0, 101, 1))
      const all = page.remove(point(1))
      page.remove(fromLook(101))
      page
        .undo(all)
        .change((look) => addToPoint(look, to, 101))
        .undo(what)
      expect(page.points().map(({ products }) => products)).toEqual(points)
    },
  )

  it('a product that was put there again can be taken out, and comes back', () => {
    const page = edit(LOOK)
    page.remove(point(0))
    page.change((look) => makePoint(look, { ...FAR, key: 1 }, 101))
    const what = page.remove(fromPoint(2, 101))
    expect(page.points()).toHaveLength(2)
    expect(page.undo(what).points().at(-1)).toEqual({
      ...FAR,
      products: [101],
      key: 1,
    })
  })

  it('it goes back after the nearest one that was before it', () => {
    const page = edit(LOOK)
    const [table, chair] = [
      page.remove(fromLook(102)),
      page.remove(fromPoint(0, 101)),
    ]
    page
      .change((look) => orderLook(look, [103, 101]))
      .change((look) => addToPoint(look, 0, 104))
      .change((look) => orderPoint(look, 0, [104, 103]))
      .undo(table, chair)
    expect(page.look().products.map(({ id }) => id)).toEqual([
      103, 101, 102, 104,
    ])
    expect(page.points()[0]?.products).toEqual([102, 101, 104, 103])
  })
})

it('the number is the one that the point has now', () => {
  const page = edit(LOOK)
  const what = page.remove(fromPoint(0, 101))
  page.change((look) => orderLook(look, [103]))
  expect(page.undo(what).numberOf(what)).toBe(1)
  const last = page.remove(fromPoint(2, 103))
  page.remove(point(0))
  expect(page.undo(last).numberOf(last)).toBe(2)
})

it('the number is right when the undo of a drag took its first product', () => {
  const page = edit(pointsOf([101, 102], [103]))
  const dragged = page.remove(drag(0, 101, 1))
  page.change((look) => orderPoint(look, 1, [101, 103]))
  const what = page.remove(point(1))
  expect(page.undo(dragged, what).numberOf(what)).toBe(2)
})
