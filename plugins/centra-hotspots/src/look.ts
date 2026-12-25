import {
  isId,
  isNothing,
  isObject,
  readItems,
  type SavedItem,
  type SavedProblem,
} from 'ui/lib/saved-items'

export const VIEWS = ['list', 'points'] as const
/** How a store shows a look: one button for all of it, or its points. */
export type View = (typeof VIEWS)[number]

export type LookImage = { id: number; filename: string }

/** Percentages of the width and of the height of the image. */
export type Place = { x: number; y: number }

export type Point = Place & {
  /** IDs in their own order, at least one. Each one is also in the look. */
  products: number[]
  /**
   * Which point it is, wherever it goes and whatever it has. Only the plugin
   * knows it: the story never gets it.
   */
  key?: number
}
export type KeyedPoint = Point & { key: number }

/**
 * An image and its products, each one once, in the order of the list. ADR 5
 * explains why the points only refer to them.
 */
export type Look = {
  view: View
  image: LookImage
  products: SavedItem[]
  points: Point[]
}

/** The look while the plugin is open. */
export type KeyedLook = Omit<Look, 'points'> & { points: KeyedPoint[] }

/** What a story saves. */
export type SavedLook = { format: 1 } & Look

export const FORMAT = 1

const once = <Value>(values: Value[]) => [...new Set(values)]

const isPercentage = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 100

const readImage = (value: unknown): LookImage | undefined => {
  if (!isObject(value)) return undefined
  const { id, filename } = value
  // Storyblok's Sandbox gives every asset the ID 0.
  const isRight = (id === 0 || isId(id)) && typeof filename === 'string'
  return isRight && filename !== '' ? { id, filename } : undefined
}

export const readPlace = (value: unknown): Place | undefined => {
  const { x, y } = Object(value)
  return isPercentage(x) && isPercentage(y) ? { x, y } : undefined
}

const readPoint = (value: unknown): Point | undefined => {
  if (!isObject(value)) return undefined
  const { products } = value
  const place = readPlace(value)
  const isRight = place && Array.isArray(products) && products.every(isId)
  return isRight ? { ...place, products: once(products) } : undefined
}

/** None may be lost, so one that is wrong makes all of them unreadable. */
export const readPoints = (value: unknown): Point[] | undefined => {
  if (!Array.isArray(value)) return undefined
  const read = value.map(readPoint)
  return read.every((point) => point !== undefined) ? read : undefined
}

/** Inside the image, with one decimal, which is what is saved. */
export const toPlace = ({ x, y }: Place): Place => {
  const inside = (value: number) =>
    Math.round(Math.min(100, Math.max(0, value)) * 10) / 10
  return { x: inside(x), y: inside(y) }
}

export const isSamePlace = (one: Place, other: Place) =>
  one.x === other.x && one.y === other.y

/** Random, so that a page never gives one that the page before gave. */
export const newKey = () => Math.random()

/** Gives a key to each point that has none, or that has the one of another. */
export const withKeys = (look: Look): KeyedLook => {
  const used = new Set<number>()
  const points = look.points.map(({ key: known, ...point }) => {
    const key = known === undefined || used.has(known) ? newKey() : known
    used.add(key)
    return { ...point, key }
  })
  return { ...look, points }
}

const hasSameProducts = (one: Point, other: Point) =>
  String(one.products) === String(other.products)

/** The ones that say best which point it is, first. */
const SAME = [
  (one: Point, other: Point) =>
    isSamePlace(one, other) && hasSameProducts(one, other),
  isSamePlace,
  hasSameProducts,
]

/** Gives each point the key of the known one that it is, as far as it is one. */
export const withKeysOf = (look: Look, known: KeyedPoint[]): Look => {
  const keys = new Map<Point, number>()
  for (const isSame of SAME) {
    for (const point of look.points) {
      if (keys.has(point)) continue
      const free = known.filter(({ key }) => ![...keys.values()].includes(key))
      const same = free.find((one) => isSame(one, point))
      if (same) keys.set(point, same.key)
    }
  }
  const points = look.points.map((point) => ({
    ...point,
    key: keys.get(point),
  }))
  return { ...look, points }
}

/** What the story has of it. */
export const withoutKeys = (look: Look): Look => ({
  ...look,
  points: look.points.map(({ key: _, ...point }) => point),
})

/** Leaves out the points without products, which stand for nothing. */
const withPoints = (look: Look, points: Point[]): Look => ({
  ...look,
  points: points.filter(({ products }) => products.length > 0),
})

/** Changes the products of each point, or only of the one at an index. */
const mapPoints = (
  look: Look,
  change: (products: number[]) => number[],
  only?: number,
) =>
  withPoints(
    look,
    look.points.map((point, index) =>
      only === undefined || only === index
        ? { ...point, products: change(point.products) }
        : point,
    ),
  )

/** At the end of the list, in no point. */
export const addToLook = (look: Look, id: number): Look =>
  look.products.some((one) => one.id === id)
    ? look
    : { ...look, products: [...look.products, { id }] }

/** At the end of a point, and of the list if it isn't there. */
export const addToPoint = (look: Look, index: number, id: number): Look =>
  look.points[index]
    ? mapPoints(
        addToLook(look, id),
        (products) => once([...products, id]),
        index,
      )
    : look

/** Where a point is made. It can have its key already, as when its card is open. */
export type NewPlace = Pick<Point, 'x' | 'y' | 'key'>

/** A new point with its first product, which is added to the list if it isn't there. */
export const makePoint = (look: Look, place: NewPlace, id: number): Look => ({
  ...addToLook(look, id),
  points: [
    ...look.points,
    { ...toPlace(place), key: place.key, products: [id] },
  ],
})

/** Two points never become one, also in the same place. */
export const movePoint = (look: Look, index: number, place: Place): Look => ({
  ...look,
  points: look.points.map((point, at) =>
    at === index ? { ...point, ...toPlace(place) } : point,
  ),
})

/** Its products stay in the list. */
export const removePoint = (look: Look, index: number): Look => ({
  ...look,
  points: look.points.filter((_, at) => at !== index),
})

/** The values in the order of the IDs, and then the ones that aren't there. */
const inOrder = <Value>(
  values: Value[],
  ids: number[],
  idOf: (value: Value) => number,
) => [
  ...ids.flatMap((id) => values.find((value) => idOf(value) === id) ?? []),
  ...values.filter((value) => !ids.includes(idOf(value))),
]

export const orderLook = (look: Look, ids: number[]): Look => ({
  ...look,
  products: inOrder(look.products, ids, ({ id }) => id),
})

export const orderPoint = (look: Look, index: number, ids: number[]): Look =>
  mapPoints(look, (products) => inOrder(products, ids, (id) => id), index)

/** From the list and from every point. */
export const removeFromLook = (look: Look, id: number): Look =>
  mapPoints(
    { ...look, products: look.products.filter((one) => one.id !== id) },
    (products) => products.filter((one) => one !== id),
  )

/** The product stays in the list. */
export const removeFromPoint = (look: Look, index: number, id: number): Look =>
  mapPoints(look, (products) => products.filter((one) => one !== id), index)

/** From a point to another one, or to a new one. It stays in the others. */
export const moveToPoint = (
  look: Look,
  from: number,
  id: number,
  to: number | NewPlace,
): Look => {
  if (to === from) return look
  const next =
    typeof to === 'number' ? addToPoint(look, to, id) : makePoint(look, to, id)
  return removeFromPoint(next, from, id)
}

/** The products always stay. */
export const withImage = (
  look: Look,
  image: LookImage,
  points: 'keep' | 'remove',
): Look => ({
  ...look,
  image,
  points: points === 'keep' ? look.points : [],
})

/** The IDs of the products that are in none of the points. */
export const unplacedOf = ({ products, points }: Look) => {
  const placed = points.flatMap((point) => point.products)
  return products.map(({ id }) => id).filter((id) => !placed.includes(id))
}

/** Reads what the story has, and changes nothing there. `null` is no look yet. */
export const readLook = (content: unknown): Look | SavedProblem | null => {
  if (isNothing(content)) return null
  if (!isObject(content)) return 'unreadable'
  const { format } = content
  if (typeof format === 'number' && format > FORMAT) return 'newer'
  const view = VIEWS.find((one) => one === content.view)
  const image = readImage(content.image)
  const products = readItems(content.products)
  const points = readPoints(content.points)
  const isRight = format === FORMAT && view && image && products && points
  if (!isRight) return 'unreadable'
  const look = withPoints({ view, image, products, points }, points)
  // Someone else can have written it, and a store asks only for `products`.
  return points.flatMap((point) => point.products).reduce(addToLook, look)
}

/** The images of Storyblok's assets that every browser shows. */
const IMAGE_FILE = /\.(avif|gif|jpe?g|png|svg|webp)$/i

/** Of what the asset selector gives, which can be any file. */
export const toImage = (asset: unknown): LookImage | undefined => {
  const image = readImage(asset)
  if (!image) return undefined
  const { id } = image
  const filename = image.filename.replace(/^\/\//, 'https://')
  if (!URL.canParse(filename)) return undefined
  const { protocol, pathname } = new URL(filename)
  const isImage = /^https?:$/.test(protocol) && IMAGE_FILE.test(pathname)
  return isImage ? { id, filename } : undefined
}
