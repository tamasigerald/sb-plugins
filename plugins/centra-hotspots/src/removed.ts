import { type Place as PlaceInList, withId } from 'ui/hooks/use-saved-content'
import { isId, readItem, type SavedItem } from 'ui/lib/saved-items'
import {
  isSamePlace,
  type Look,
  type Place,
  type Point,
  putPointsBack,
  readPlace,
  readPoints,
  removeFromPoint,
} from './look'

/** A point that a product was taken out of, and how to find it again. */
type LeftPoint = Place & {
  /** The products that stayed in it, which also say which one it is once it moves. */
  others: number[]
  /** The IDs that were before the product. */
  before: number[]
  /** The points that were before this one. */
  after: Place[]
}

/** All the points, before another image. */
type RemovedPoints = { points: Point[] }
/** One point. Its number is for the notice. */
type RemovedPoint = { point: Point; number: number; after: Place[] }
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
  to?: Place & { number: number }
}
export type Removed = RemovedPoints | RemovedPoint | RemovedProduct

const placeOf = ({ x, y }: Place): Place => ({ x, y })

const withPoint = (look: Look, point: Point, after: Place[]): Look => {
  const isBefore = (one: Point) =>
    after.some((place) => isSamePlace(place, one))
  const index = look.points.findLastIndex(isBefore) + 1
  return { ...look, points: look.points.toSpliced(index, 0, point) }
}

const hasSame = (some: number[], others: number[]) =>
  some.length === others.length && some.every((id) => others.includes(id))

/** Makes the point again when it isn't there, as when nothing else was in it. */
const withProductIn = (
  look: Look,
  id: number,
  { others, before, after, ...place }: LeftPoint,
): Look => {
  const isThere = (point: Point) => isSamePlace(point, place)
  const isSame = ({ products }: Point) => hasSame(products, others)
  // Two points can be in the same place. The first of these that finds one says it.
  const index =
    [(point: Point) => isThere(point) && isSame(point), isThere, isSame]
      .map((isIt) => look.points.findIndex(isIt))
      .find((at) => at >= 0) ?? -1
  if (index < 0) return withPoint(look, { ...place, products: [id] }, after)
  const lost: PlaceInList = { id, before }
  return {
    ...look,
    points: look.points.map((point, at) =>
      at === index
        ? { ...point, products: withId(point.products, lost) }
        : point,
    ),
  }
}

const isIn = (look: Look, id: number) =>
  look.products.some((one) => one.id === id)

/** Nothing, when it has no place to go back to. */
export const putBack = (look: Look, removed: Removed): Look | undefined => {
  if ('points' in removed) return putPointsBack(look, removed.points)
  if ('point' in removed) {
    const products = removed.point.products.filter((id) => isIn(look, id))
    return products.length > 0
      ? withPoint(look, { ...removed.point, products }, removed.after)
      : undefined
  }
  const { id, item, before, from, to } = removed
  // The other way round: it was added again, or it left the look since.
  if (isIn(look, id) === (item !== undefined)) return undefined
  const place = { id, before }
  const ids = withId(
    look.products.map((one) => one.id),
    place,
  )
  const known = item ? [...look.products, item] : look.products
  const products = ids.flatMap((id) => known.find((one) => one.id === id) ?? [])
  const target = to
    ? look.points.findIndex(
        (point) => isSamePlace(point, to) && point.products.includes(id),
      )
    : -1
  const next = from.reduce((now, point) => withProductIn(now, id, point), {
    ...removeFromPoint(look, target, id),
    products,
  })
  return JSON.stringify(next) === JSON.stringify(look) ? undefined : next
}

/** The look as if nothing that can still come back had been removed. */
export const wholeOf = (look: Look, removed: readonly Removed[]) =>
  removed.reduceRight<Look>((now, one) => putBack(now, one) ?? now, look)

/**
 * The same point with what was removed from it earlier, from `wholeOf`. It has
 * fewer products, or isn't there, when one was dragged to it and can go back.
 */
const wholePoint = (point: Point, whole: Look) => {
  const inPlace = whole.points.filter((one) => isSamePlace(one, point))
  const hasAll = ({ products }: Point) =>
    point.products.every((id) => products.includes(id))
  return inPlace.find(hasAll) ?? inPlace[0]
}

const pointsBefore = (look: Look, whole: Look, point: Point) => {
  const known = wholePoint(point, whole)
  const { points } = known ? whole : look
  return points.slice(0, points.indexOf(known ?? point)).map(placeOf)
}

type Taken = {
  /** The index of the only point that it leaves. */
  point: number
  /** Where it goes instead. */
  to?: Place & { number: number }
}

/** What is needed to put a product back, from the look before it goes. */
export const productToRemove = (
  look: Look,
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
    const known = wholePoint(point, whole)?.products ?? []
    const products = known.includes(id) ? known : point.products
    return [
      {
        ...placeOf(point),
        others: point.products.filter((one) => one !== id),
        before: products.slice(0, products.indexOf(id)),
        after: pointsBefore(look, whole, point),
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
  look: Look,
  whole: Look,
  index: number,
): RemovedPoint => {
  const point = look.points[index] as Point
  return {
    point,
    number: index + 1,
    after: pointsBefore(look, whole, point),
  }
}

const areIds = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every(isId)
const isNumber = (value: unknown) =>
  value === undefined || (Number.isSafeInteger(value) && Number(value) > 0)

const readPlaces = (value: unknown) => {
  if (!Array.isArray(value)) return undefined
  const places = value.map(readPlace)
  return places.every((place) => place !== undefined) ? places : undefined
}

const readLeftPoint = (value: unknown): LeftPoint | undefined => {
  const { others, before } = Object(value)
  const place = readPlace(value)
  const after = readPlaces(Object(value).after)
  return place && after && areIds(others) && areIds(before)
    ? { ...place, others, before, after }
    : undefined
}

/** Checks what the page before removed. Any plugin can write there. */
export const readRemoved = (value: unknown): Removed | undefined => {
  const read = Object(value)
  if ('points' in read) {
    const points = readPoints(read.points)
    return points && { points }
  }
  const { number } = read
  if (!isNumber(number)) return undefined
  if ('point' in read) {
    const [point] = readPoints([read.point]) ?? []
    const after = readPlaces(read.after)
    return point && after && number ? { point, number, after } : undefined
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
  const to = readPlace(read.to)
  return to && read.to.number && isNumber(read.to.number)
    ? { ...base, number, to: { ...to, number: read.to.number } }
    : undefined
}
