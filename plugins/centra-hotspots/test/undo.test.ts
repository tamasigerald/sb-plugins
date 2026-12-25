// The undos of the editor over generated sequences: changes, undos in any order,
// and new pages between them. What each undo gives back is in removed.test.ts.
import { act, renderHook } from '@testing-library/react'
import { announce } from 'ui/lib/announce'
import { leavePlace } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { beforeEach, expect, it, vi } from 'vitest'
import { type KeyedLook, newKey } from '../src/look'
import { useLook } from '../src/use-look'
import { LOOK as SAVED } from './open'

vi.mock('ui/lib/announce', () => ({ announce: vi.fn() }))
vi.mock('ui/lib/toast', () => ({
  FIELD_NOTICE: {},
  toast: Object.assign(vi.fn(), { dismiss: vi.fn() }),
}))

const LOOK = {
  ...SAVED,
  products: [101, 102, 103, 104].map((id) => ({ id })),
  points: [
    { x: 10, y: 10, products: [103, 101, 102] },
    { x: 20, y: 20, products: [101] },
    // Two in the same place.
    { x: 20, y: 20, products: [102, 104] },
  ],
}

/** The notices that are there, with what pressing "Undo" does. */
const offered = new Map<unknown, () => void>()
beforeEach(() => {
  offered.clear()
  vi.mocked(toast).mockImplementation((_, options) => {
    const { id, action } = options as unknown as {
      id: number
      action: { onClick: () => void }
    }
    offered.set(id, action.onClick)
    return id
  })
  vi.mocked(toast.dismiss).mockImplementation((id) => {
    offered.delete(id)
    return id ?? ''
  })
})

/** The same numbers for the same seed, from 0 to 1. */
const randomOf = (seed: number) => {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

const openPage = (content: unknown) => {
  leavePlace('opening')
  offered.clear()
  const saved = [content]
  const hook = renderHook(() =>
    useLook({
      content,
      language: 'default',
      isDemo: false,
      isInModal: true,
      setContent: async (next) => saved.push(next),
      withCopies: (products) => products,
    }),
  )
  return { ...hook, saved }
}

type Rules = {
  /** Also puts back by hand what was removed. */
  byHand?: boolean
  /** Also changes the orders. */
  sorts?: boolean
}

/** An editor who does anything, in any order. */
const start = (seed: number, { byHand = false, sorts = false }: Rules) => {
  const random = randomOf(seed)
  const pick = <One>(all: One[]) =>
    all[Math.floor(random() * all.length)] as One
  let page = openPage(LOOK)
  const look = () => page.result.current.saved as KeyedLook
  const changes = () => page.result.current
  /** The look with every change but the ones that remove or drag something. */
  const kept = structuredClone(look())
  const keptPoint = (key: number) =>
    kept.points.find((point) => point.key === key)
  /** Where each product has ever been. */
  const been = new Set(
    kept.points.flatMap(({ key, products }) =>
      products.map((id) => `${key}/${id}`),
    ),
  )
  /** What was put in a point by hand, and is still there. */
  let put: { key: number; id: number }[] = []
  /** Which points each notice is about. */
  const about = new Map<unknown, number[]>()
  const nameOf = (id: number) => `Product ${id}`
  let last = 104
  let hasSaved = false

  const remove = (keys: number[], how: () => void) => {
    const before = [...offered.keys()]
    act(how)
    put = put.filter(isThere)
    const made = [...offered.keys()].find((id) => !before.includes(id))
    if (made !== undefined) about.set(made, keys)
  }
  const placed = () =>
    look().points.flatMap(({ key, products }, index) =>
      products.map((id) => ({ key, index, id })),
    )
  const isThere = (one: { key: number; id: number }) =>
    placed().some(({ key, id }) => key === one.key && id === one.id)
  /** Where a product can go. */
  const freeFor = (id: number) =>
    look().points.flatMap(({ key, products }, index) => {
      const isFree = byHand ? !products.includes(id) : !been.has(`${key}/${id}`)
      return isFree ? [{ key, index }] : []
    })
  const place = () => ({ x: pick([0, 20, 50]), y: pick([0, 20, 50]) })
  const makePoint = (id: number) => {
    const at = { ...place(), key: newKey() }
    kept.points.push({ ...at, products: [id] })
    been.add(`${at.key}/${id}`)
    put.push({ key: at.key, id })
    act(() => changes().makePoint(at, id))
  }

  const steps = [
    () => {
      const product = pick(look().products)
      if (product)
        remove([], () => changes().remove(product.id, nameOf(product.id)))
    },
    () => {
      const index = Math.floor(random() * look().points.length)
      const key = look().points[index]?.key
      if (key !== undefined) remove([key], () => changes().removePoint(index))
    },
    () => {
      const one = pick(placed())
      if (one)
        remove([one.key], () =>
          changes().removeFromPoint(one.index, one.id, nameOf(one.id)),
        )
    },
    // Twice, because the undo of a drag is the hardest one.
    ...[1, 2].map(() => () => {
      const one = pick(placed())
      const to = one && pick(freeFor(one.id))
      if (!to) return
      been.add(`${to.key}/${one.id}`)
      remove([one.key], () =>
        changes().moveToPoint(one.index, one.id, nameOf(one.id), to.index),
      )
    }),
    () => {
      const one = pick(placed())
      if (!one) return
      const at = { ...place(), key: newKey() }
      // Something else can be put in it, which then stays there.
      kept.points.push({ ...at, products: [] })
      been.add(`${at.key}/${one.id}`)
      remove([one.key], () =>
        changes().moveToPoint(one.index, one.id, nameOf(one.id), at),
      )
    },
    () => {
      if (random() < 0.7 || look().points.length === 0) return
      remove(
        look().points.map(({ key }) => key),
        () => changes().setImage(LOOK.image, 'remove'),
      )
    },
    () => {
      const index = Math.floor(random() * look().points.length)
      const point = look().points[index]
      if (!point) return
      const to = place()
      Object.assign(keptPoint(point.key) ?? {}, to)
      act(() => changes().movePoint(index, to))
    },
    () => {
      last += 1
      kept.products.push({ id: last })
      act(() => changes().add(last))
    },
    () => {
      const product = pick(look().products)
      if (product) makePoint(product.id)
    },
    () => {
      const product = pick(byHand ? kept.products : look().products)
      const to = product && pick(freeFor(product.id))
      if (!to) return
      const { products = [] } = keptPoint(to.key) ?? {}
      if (!products.includes(product.id)) products.push(product.id)
      been.add(`${to.key}/${product.id}`)
      put.push({ key: to.key, id: product.id })
      act(() => changes().addToPoint(to.index, product.id))
    },
    () => {
      const { saved } = page
      // Before the first change, there is nothing to go on with.
      if (!hasSaved && saved.length === 1) return
      hasSaved = true
      page.unmount()
      page = openPage(JSON.parse(JSON.stringify(saved.at(-1))))
    },
  ]
  if (byHand) {
    steps.push(() => act(() => changes().add(pick(kept.products).id)))
    // By chance alone it is too rare: a product that left the look, while a point
    // where it was dragged to came back without it.
    steps.push(() => {
      const one = pick(placed())
      const to = one && pick(freeFor(one.id))
      if (!to) return
      remove([one.key], () =>
        changes().moveToPoint(one.index, one.id, nameOf(one.id), to.index),
      )
      const index = look().points.findIndex(({ key }) => key === to.key)
      remove([to.key], () => changes().removePoint(index))
      const undoPoint = [...offered].at(-1)
      remove([], () => changes().remove(one.id, nameOf(one.id)))
      if (undoPoint) press(undoPoint[0])
    })
  }
  if (sorts) {
    steps.push(() => {
      const ids = look().products.map(({ id }) => id)
      act(() => changes().reorder(ids.toSorted(() => random() - 0.5)))
    })
    steps.push(() => {
      const index = Math.floor(random() * look().points.length)
      const ids = look().points[index]?.products.toSorted(() => random() - 0.5)
      if (ids) act(() => changes().reorderPoint(index, ids))
    })
  }

  /** What is right after anything. */
  const check = () => {
    const { products, points } = look()
    const ids = products.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(points.map(({ key }) => key)).size).toBe(points.length)
    for (const point of points) {
      expect(point.products).not.toEqual([])
      expect(new Set(point.products).size).toBe(point.products.length)
      expect(ids).toEqual(expect.arrayContaining(point.products))
    }
    // Once dragged, it can be put in its old point again by hand, and be in both.
    if (byHand) return
    for (const id of ids) {
      const isIn = ({ products }: { products: number[] }) =>
        products.includes(id)
      expect(points.filter(isIn).length).toBeLessThanOrEqual(
        kept.points.filter(isIn).length,
      )
    }
  }

  const press = (id: unknown) => {
    const undo = offered.get(id)
    if (!undo) return
    const before = look()
    offered.delete(id)
    vi.mocked(announce).mockClear()
    act(undo)
    const after = look()
    check()
    expect(after).not.toEqual(before)
    expect(put.filter((one) => !isThere(one))).toEqual([])

    // What a screen reader hears is so.
    const text = vi.mocked(announce).mock.calls[0]?.[0] ?? ''
    const [, product] = /^Product (\d+) is back/.exec(text) ?? []
    const [, number] =
      /^Point (\d+) is back$/.exec(text) ?? / in point (\d+)$/.exec(text) ?? []
    if (product) expect(after.products).toContainEqual({ id: Number(product) })
    else if (!number) {
      const there = after.points.filter(({ key }) =>
        about.get(id)?.includes(key),
      )
      const changed = there.filter(({ key, products }) => {
        const old = before.points.find((point) => point.key === key)?.products
        return products.some((one) => !old?.includes(one))
      })
      const [, count, verb] = /^(\d+) points? (is|are) back$/.exec(text) ?? []
      expect(verb).toBe(count === '1' ? 'is' : 'are')
      expect(Number(count)).toBeGreaterThanOrEqual(changed.length)
      // One whose products were all put there again by hand can count too.
      expect(Number(count)).toBeLessThanOrEqual(
        (byHand ? there : changed).length,
      )
    }
    if (number) {
      const point = after.points[Number(number) - 1]
      expect(point?.key).toBe(about.get(id)?.[0])
      if (product) expect(point?.products).toContain(Number(product))
    }

    // Only what was dragged leaves a point, and the rest keeps its order.
    const idsOf = ({ products }: KeyedLook) => products.map(({ id }) => id)
    const old = idsOf(before)
    expect(idsOf(after).filter((one) => old.includes(one))).toEqual(old)
    const moved = number && product ? Number(product) : undefined
    for (const { key, products } of before.points) {
      const now = after.points.find((point) => point.key === key)?.products
      const others = products.filter((one) => one !== moved)
      expect((now ?? []).filter((one) => others.includes(one))).toEqual(others)
    }
    const keysOf = ({ points }: KeyedLook) => points.map(({ key }) => key)
    const isInBoth = (key: number) =>
      keysOf(before).includes(key) && keysOf(after).includes(key)
    expect(keysOf(after).filter(isInBoth)).toEqual(
      keysOf(before).filter(isInBoth),
    )
  }

  return {
    kept,
    look,
    change: () => {
      pick(steps)()
      check()
    },
    undo: () => press(pick([...offered.keys()])),
    random,
    close: () => page.unmount(),
  }
}

const SEEDS = Array.from({ length: 400 }, (_, seed) => seed)
const withPoints = ({ points, ...look }: KeyedLook) => ({
  ...look,
  points: points.filter(({ products }) => products.length > 0),
})
/** Where the order of what isn't seen can only be guessed. */
const sorted = ({ products, points, ...look }: KeyedLook) => ({
  ...look,
  products: products.toSorted((one, other) => one.id - other.id),
  points: points
    .map((point) => ({ ...point, products: point.products.toSorted() }))
    .toSorted((one, other) => one.key - other.key),
})

it.each([
  ['as if nothing had been removed', {}, withPoints],
  [
    'the same things after they were sorted',
    { sorts: true },
    (look: KeyedLook) => sorted(withPoints(look)),
  ],
])('all the undos leave %s, whatever their order', (_, rules, of) => {
  for (const seed of SEEDS) {
    const editor = start(seed, rules)
    for (let step = 0; step < 12; step += 1) {
      if (editor.random() < 0.25) editor.undo()
      else {
        const before = [...offered.keys()]
        editor.change()
        // None goes away because of another change.
        expect([...offered.keys()], `seed ${seed}`).toEqual(
          expect.arrayContaining(before),
        )
      }
    }
    while (offered.size > 0) editor.undo()
    expect(of(editor.look()), `seed ${seed}`).toEqual(of(editor.kept))
    editor.close()
  }
})

it('an undo only gives back its own, also after something is put back by hand', () => {
  for (const seed of SEEDS) {
    const editor = start(seed, { byHand: true, sorts: true })
    for (let step = 0; step < 16; step += 1) {
      if (editor.random() < 0.35) editor.undo()
      else editor.change()
    }
    while (offered.size > 0) editor.undo()
    editor.close()
  }
})
