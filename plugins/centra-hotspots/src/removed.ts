import { type Place as PlaceInList, withId } from 'ui/hooks/use-saved-content'
import { isId, readItem, type SavedItem } from 'ui/lib/saved-items'
import {
  type KeyedLook,
  type KeyedPoint,
  type Look,
  type Place,
  type Point,
  readPlace,
  readPoints,
  removeFromPoint,
} from './look'

/** A point that a product was taken out of. */
type LeftPoint = Place & {
  key: number
  /** The IDs that were before the product. */
  before: number[]
  /** The keys of the points that were before this one. */
  after: number[]
}

/** All the points, before another image. */
type RemovedPoints = { points: KeyedPoint[] }
/** One point. Its number is for the notice. */
type RemovedPoint = { point: KeyedPoint; number: number; after: number[] }
type RemovedProduct = {
  id: number
  /** For the notice and for a screen reader. */
  name: string
  /** What the story had of it. Without it, the product is still in the look. */
  item?: SavedItem
  /** The IDs that were before it in the look. */
  before: number[]
  from: LeftPoint[]
  /** The number of the point, when it is only taken out of one. */
  number?: number
  /** The point where it was dragged to. */
  to?: { key: number; number: number }
}
export type Removed = RemovedPoints | RemovedPoint | RemovedProduct

const withPoint = (look: Look, point: Point, after: number[]): Look => {
  const index =
    look.points.findLastIndex(({ key = 0 }) => after.includes(key)) + 1
  return { ...look, points: look.points.toSpliced(index, 0, point) }
}

const mapPoint = (look: Look, key: number, change: (point: Point) => Point) => {
  const points = look.points.map((point) =>
    point.key === key ? change(point) : point,
  )
  return { ...look, points }
}

const has = (look: Look, key: number) =>
  look.points.some((point) => point.key === key)

/** Where a point that is gone was at the end. It can have moved after a removal. */
const lastPlaceOf = (key: number, removed: readonly Removed[]) =>
  removed
    .flatMap((one): (Place & { key: number })[] => {
      if ('points' in one) return one.points
      return 'point' in one ? [one.point] : one.from
    })
    .findLast((point) => point.key === key)

/** Makes the point again when it isn't there, as when nothing else was in it. */
const withProductIn = (
  look: Look,
  id: number,
  { key, before, after, ...place }: LeftPoint,
  removed: readonly Removed[],
): Look => {
  if (!has(look, key)) {
    const { x, y } = lastPlaceOf(key, removed) ?? place
    return withPoint(look, { x, y, key, products: [id] }, after)
  }
  const lost: PlaceInList = { id, before }
  return mapPoint(look, key, (point) => ({
    ...point,
    products: withId(point.products, lost),
  }))
}

const isIn = (look: Look, id: number) =>
  look.products.some((one) => one.id === id)

/** With those of its products that are still in the look. */
const withPointBack = (look: Look, point: KeyedPoint, after: number[]) => {
  const products = point.products.filter((id) => isIn(look, id))
  if (products.length === 0) return look
  if (!has(look, point.key))
    return withPoint(look, { ...point, products }, after)
  // One of its products came back first.
  return mapPoint(look, point.key, (now) => ({
    ...now,
    products: now.products.reduce(
      (ids, id, index, all) => withId(ids, { id, before: all.slice(0, index) }),
      products,
    ),
  }))
}

/** Nothing, when that would change nothing. */
const ifOther = (next: Look, look: Look) =>
  JSON.stringify(next) === JSON.stringify(look) ? undefined : next

/** Nothing, when it has no place to go back to. */
export const putBack = (
  look: Look,
  one: Removed,
  /** All that can still come back. */
  removed: readonly Removed[],
): Look | undefined => {
  if ('points' in one) {
    const next = one.points.reduce<Look>((now, point, index, all) => {
      const after = all.slice(0, index).map(({ key }) => key)
      return withPointBack(now, point, after)
    }, look)
    return ifOther(next, look)
  }
  if ('point' in one)
    return ifOther(withPointBack(look, one.point, one.after), look)
  const { id, item, before, from, to } = one
  // The other way round: it was added again, or it left the look since.
  if (isIn(look, id) === (item !== undefined)) return undefined
  const place = { id, before }
  const ids = withId(
    look.products.map((product) => product.id),
    place,
  )
  const known = item ? [...look.products, item] : look.products
  const products = ids.flatMap(
    (id) => known.find((product) => product.id === id) ?? [],
  )
  const target = to ? look.points.findIndex(({ key }) => key === to.key) : -1
  const next = from.reduce(
    (now, point) => withProductIn(now, id, point, removed),
    { ...removeFromPoint(look, target, id), products },
  )
  return ifOther(next, look)
}

/** The look as if nothing that can still come back had been removed. */
export const wholeOf = (look: Look, removed: readonly Removed[]) =>
  removed.reduceRight<Look>(
    (now, one) => putBack(now, one, removed) ?? now,
    look,
  )

/**
 * The keys of the points before one, with those that were removed earlier. It
 * isn't in `wholeOf` when a product was dragged to it and can go back.
 */
const keysBefore = (look: Look, whole: Look, key: number) => {
  const { points } = has(whole, key) ? whole : look
  const index = points.findIndex((point) => point.key === key)
  return points.slice(0, index).flatMap(({ key = [] }) => key)
}

type Taken = {
  /** The index of the only point that it leaves. */
  point: number
  /** Where it goes instead. */
  to?: RemovedProduct['to']
}

/** What is needed to put a product back, from the look before it goes. */
export const productToRemove = (
  look: KeyedLook,
  /** From `wholeOf`, so that what was removed earlier has its place too. */
  whole: Look,
  id: number,
  name: string,
  taken?: Taken,
): RemovedProduct => {
  const ids = whole.products.map((one) => one.id)
  const from = look.points.flatMap((point, index): LeftPoint[] => {
    if (!point.products.includes(id)) return []
    if (taken && taken.point !== index) return []
    const { x, y, key } = point
    const known = whole.points.find((one) => one.key === key)?.products ?? []
    // Without it when it was dragged there and can go back.
    const products = known.includes(id) ? known : point.products
    return [
      {
        x,
        y,
        key,
        before: products.slice(0, products.indexOf(id)),
        after: keysBefore(look, whole, key),
      },
    ]
  })
  return {
    id,
    name,
    before: ids.slice(0, ids.indexOf(id)),
    from,
    ...(taken
      ? { number: taken.point + 1, to: taken.to }
      : { item: look.products.find((one) => one.id === id) }),
  }
}

export const pointToRemove = (
  look: KeyedLook,
  whole: Look,
  index: number,
): RemovedPoint => {
  const point = look.points[index] as KeyedPoint
  return {
    point,
    number: index + 1,
    after: keysBefore(look, whole, point.key),
  }
}

const areIds = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every(isId)
const isNumber = (value: unknown) =>
  value === undefined || (Number.isSafeInteger(value) && Number(value) > 0)
const isKey = (value: unknown): value is number => typeof value === 'number'
const areKeys = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every(isKey)

/** The points with the keys that the page before gave them, as far as it did. */
export const withKeysOf = (points: Point[], before: unknown): Point[] =>
  points.map((point, index) => {
    const { key } = Object(Object(before)[index])
    return isKey(key) ? { ...point, key } : point
  })

const readKeyedPoints = (value: unknown): KeyedPoint[] | undefined => {
  const points = withKeysOf(readPoints(value) ?? [], value)
  const isRight = (all: Point[]): all is KeyedPoint[] =>
    all.length > 0 && all.every(({ key }) => key !== undefined)
  return isRight(points) ? points : undefined
}

const readLeftPoint = (value: unknown): LeftPoint | undefined => {
  const { key, before, after } = Object(value)
  const place = readPlace(value)
  return place && isKey(key) && areIds(before) && areKeys(after)
    ? { ...place, key, before, after }
    : undefined
}

/** Checks what the page before removed. Any plugin can write there. */
export const readRemoved = (value: unknown): Removed | undefined => {
  const read = Object(value)
  if ('points' in read) {
    const points = readKeyedPoints(read.points)
    return points && { points }
  }
  const { number } = read
  if (!isNumber(number)) return undefined
  if ('point' in read) {
    const [point] = readKeyedPoints([read.point]) ?? []
    const { after } = read
    return point && areKeys(after) && number
      ? { point, number, after }
      : undefined
  }
  const { id, name, before } = read
  if (!isId(id) || typeof name !== 'string' || !areIds(before)) return undefined
  if (!Array.isArray(read.from)) return undefined
  const from = read.from.map(readLeftPoint)
  const areRight = (points: unknown[]): points is LeftPoint[] =>
    points.every((point) => point !== undefined)
  if (!areRight(from)) return undefined
  const base = { id, name, before, from }
  if (read.item !== undefined) {
    const item = readItem(read.item)
    return item && item.id === id ? { ...base, item } : undefined
  }
  if (!number) return undefined
  if (read.to === undefined) return { ...base, number }
  const { key, number: toNumber } = Object(read.to)
  return isKey(key) && toNumber && isNumber(toNumber)
    ? { ...base, number, to: { key, number: toNumber } }
    : undefined
}
