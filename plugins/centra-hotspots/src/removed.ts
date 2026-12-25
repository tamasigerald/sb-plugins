import { withId } from 'ui/hooks/use-saved-content'
import { isId, readItems } from 'ui/lib/saved-items'
import {
  type KeyedLook,
  type Look,
  newKey,
  type Place,
  readPlace,
  withKeys,
} from './look'

/** A product in a point. */
type Placed = {
  id: number
  /** Which one it is, also when the same product is put in that point again. */
  key: number
  /** Whether it was taken out. It keeps its place. */
  isOut: boolean
  /** The key of the one that was dragged out of another point to make it. */
  from?: number
}
type WholePoint = Place & { key: number; products: Placed[] }

/**
 * The look with all that was removed, each thing marked and in its place. What
 * is seen is what has no mark, and an undo only takes away the marks that its
 * removal made. So the order of the undos, and what changes between them, don't
 * matter.
 */
export type Whole = Omit<Look, 'points'> & {
  points: WholePoint[]
  /** The IDs of the products that aren't in the look. */
  gone: number[]
}

/** The marks that a removal made, and what its notice says. */
export type Removed = {
  /** The keys of what it took out of points. */
  out: number[]
  /** The product that it took out of the look. */
  gone?: number
  /** The name of a product. Without it, it is a point, or several. */
  name?: string
  /** The number that the point had. */
  point?: number
  /** The number of the point where the product was dragged to. */
  to?: number
  /** How many points another image removed. */
  points?: number
}

const placedOf = ({ points }: Whole) => points.flatMap((one) => one.products)
const keyOf = ({ key }: { key: number }) => key
const idOf = ({ id }: { id: number }) => id

/** What the editor sees. */
export const shownOf = ({ gone, ...look }: Whole): KeyedLook => {
  const points = look.points.map(({ x, y, key, products }) => {
    const ids = products
      .filter(({ id, isOut }) => !isOut && !gone.includes(id))
      .map(idOf)
    // One that came back can also have been put there again by hand.
    return { x, y, products: [...new Set(ids)], key }
  })
  return {
    ...look,
    products: look.products.filter(({ id }) => !gone.includes(id)),
    points: points.filter(({ products }) => products.length > 0),
  }
}

/** What is seen in its order, and the others after the nearest that was before them. */
const inPlace = <One>(seen: One[], all: One[], keyOf: (one: One) => number) => {
  const keys = all
    .map(keyOf)
    .reduce(
      (now, id, index, before) =>
        withId(now, { id, before: before.slice(0, index) }),
      seen.map(keyOf),
    )
  const known = [...seen, ...all]
  return keys.flatMap((key) => known.find((one) => keyOf(one) === key) ?? [])
}

/** Changes what is seen. What goes away is only marked. */
export const withChange = (
  whole: Whole,
  change: (look: KeyedLook) => Look,
): Whole => {
  const { points, ...look } = withKeys(change(shownOf(whole)))
  const isIn = (id: number) => look.products.some((one) => one.id === id)
  const isSeen = (key: number, id: number) =>
    points.some((point) => point.key === key && point.products.includes(id))
  const taken: Placed[] = []
  const marked = whole.points.map((point) => ({
    ...point,
    products: point.products.map((one) => {
      // Its point came back, and it only waits for its product.
      const isWaiting = whole.gone.includes(one.id) && !isIn(one.id)
      if (one.isOut || isWaiting || isSeen(point.key, one.id)) return one
      taken.push(one)
      return { ...one, isOut: true }
    }),
  }))
  const seen = points.map(({ x, y, key, products }): WholePoint => {
    const before = marked.find((point) => point.key === key)?.products ?? []
    const now = products.flatMap((id): Placed[] => {
      const known = before.filter((one) => !one.isOut && one.id === id)
      // It had left the look, so it was put here by hand and not by a drag.
      const isAgain = whole.gone.includes(id)
      if (known.length > 0)
        return isAgain ? known.map(({ from, ...one }) => one) : known
      const from = isAgain ? undefined : taken.find((one) => one.id === id)?.key
      return [{ id, key: newKey(), isOut: false, from }]
    })
    return { x, y, key, products: inPlace(now, before, keyOf) }
  })
  const products = inPlace(look.products, whole.products, idOf)
  return {
    ...look,
    products,
    points: inPlace(seen, marked, keyOf),
    gone: products.map(idOf).filter((id) => !isIn(id)),
  }
}

/** A look that nothing was removed from. */
export const wholeOf = (look: Look): Whole =>
  withChange({ ...look, products: [], points: [], gone: [] }, () => look)

/** The marks that a change made. */
export const takenOf = (
  before: Whole,
  after: Whole,
): Pick<Removed, 'out' | 'gone'> => {
  const outOf = (whole: Whole) =>
    placedOf(whole)
      .filter(({ isOut }) => isOut)
      .map(keyOf)
  const known = outOf(before)
  return {
    out: outOf(after).filter((key) => !known.includes(key)),
    gone: after.gone.find((id) => !before.gone.includes(id)),
  }
}

/** Without the marks. One that was put there again by hand keeps its place. */
const withBack = (products: Placed[], out: number[]) => {
  const seenOf = (id: number) =>
    products.find((one) => one.id === id && !one.isOut)
  return products.flatMap((one) => {
    if (out.includes(one.key))
      return seenOf(one.id) ? [] : [{ ...one, isOut: false }]
    if (one !== seenOf(one.id)) return [one]
    const others = products.filter(
      ({ id, key }) => id === one.id && out.includes(key),
    )
    return [one, ...others.map((other) => ({ ...other, isOut: false }))]
  })
}

/** Takes the marks away, and what a drag made with it, wherever it went then. */
const withoutMarks = (whole: Whole, { out, gone }: Removed): Whole => {
  const placed = placedOf(whole)
  const family = [...out]
  for (const key of family) {
    const made = placed.filter((one) => one.from === key).map(keyOf)
    family.push(...made.filter((one) => !family.includes(one)))
  }
  const moved = family.slice(out.length)
  return {
    ...whole,
    points: whole.points.map((point) => ({
      ...point,
      products: withBack(
        point.products.filter(({ key }) => !moved.includes(key)),
        out,
      ),
    })),
    gone: whole.gone.filter((id) => id !== gone),
  }
}

const isSame = (one: Whole, other: Whole) =>
  JSON.stringify(shownOf(one)) === JSON.stringify(shownOf(other))

/** Nothing, when that would change nothing that is seen. */
export const putBack = (
  whole: Whole,
  one: Removed,
  /** All that can still come back. */
  removed: readonly Removed[],
): Whole | undefined => {
  // It was added again by hand.
  if (one.gone !== undefined && !whole.gone.includes(one.gone)) return undefined
  const next = withoutMarks(whole, one)
  // When all that it took out of a point has left the look since, that comes
  // back too.
  const waiting = next.points.flatMap(({ products }) => {
    const ids = products.filter(({ key }) => one.out.includes(key)).map(idOf)
    return ids.every((id) => next.gone.includes(id)) ? ids : []
  })
  const all = removed
    .filter(({ gone }) => waiting.some((id) => id === gone))
    .reduce(withoutMarks, next)
  return isSame(all, whole) ? undefined : all
}

/**
 * The numbers that the points of a removal have now. The undo of a drag can have
 * taken some of its products away since, and then a point with no other.
 */
export const numbersNow = (whole: Whole, { out }: Removed) => {
  const keys = whole.points
    .filter(({ products }) => products.some(({ key }) => out.includes(key)))
    .map(keyOf)
  return shownOf(whole).points.flatMap(({ key }, index) =>
    keys.includes(key) ? [index + 1] : [],
  )
}

const isNumber = (value: unknown): value is number => typeof value === 'number'
const isMissingOr = (is: (value: unknown) => boolean, value: unknown) =>
  value === undefined || is(value)
const areAll = <One>(
  value: unknown,
  is: (one: unknown) => one is One,
): value is One[] => Array.isArray(value) && value.every(is)
const hasOwnKeys = (all: { key: number }[]) =>
  new Set(all.map(keyOf)).size === all.length

/** None may be lost, so one that is wrong makes all of them unreadable. */
const readAll = <One>(
  value: unknown,
  read: (one: unknown) => One | undefined,
): One[] | undefined => {
  if (!Array.isArray(value)) return undefined
  const all = value.map(read)
  return all.every((one) => one !== undefined) ? all : undefined
}

const readPlaced = (value: unknown): Placed | undefined => {
  const { id, key, isOut, from } = Object(value)
  return isId(id) &&
    isNumber(key) &&
    typeof isOut === 'boolean' &&
    isMissingOr(isNumber, from)
    ? { id, key, isOut, from }
    : undefined
}

const readWholePoint = (value: unknown): WholePoint | undefined => {
  const { key, products: placed } = Object(value)
  const place = readPlace(value)
  const products = readAll(placed, readPlaced)
  return place && isNumber(key) && products
    ? { ...place, key, products }
    : undefined
}

/** Checks what the page before knew of a look. Any plugin can write there. */
export const readWhole = (look: Whole, value: unknown): Whole | undefined => {
  const { gone, ...read } = Object(value)
  const products = readItems(read.products)
  const points = readAll(read.points, readWholePoint)
  if (!products || !points || !areAll(gone, isId)) return undefined
  const whole = { ...look, products, points, gone }
  const placed = placedOf(whole)
  const isRight =
    hasOwnKeys(points) &&
    hasOwnKeys(placed) &&
    // What is gone is there too.
    placed.every(({ id }) => products.some((one) => one.id === id))
  return isRight ? whole : undefined
}

const isCount = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

/** Checks what the page before removed. Any plugin can write there. */
export const readRemoved = (value: unknown): Removed | undefined => {
  const { out, gone, name, point, to, points } = Object(value)
  const isRight =
    areAll(out, isNumber) &&
    isMissingOr(isId, gone) &&
    isMissingOr((one) => typeof one === 'string' && one !== '', name) &&
    [point, to, points].every((one) => isMissingOr(isCount, one)) &&
    (name ?? point ?? points) !== undefined
  return isRight ? { out, gone, name, point, to, points } : undefined
}
