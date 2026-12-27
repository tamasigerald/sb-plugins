type Id = number | string

export type Look<Product> = {
  view: 'list' | 'points'
  image: { id: number; filename: string }
  products: Product[]
  /** `x` and `y` are percentages of the width and the height of the image. */
  points: { x: number; y: number; products: Product[] }[]
}

const isId = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

const isListOf = (value: unknown, isRight: (item: unknown) => boolean) =>
  Array.isArray(value) && value.every((item) => isRight(item))

const isImage = (value: unknown) => {
  const { id, filename } = Object(value)
  return (id === 0 || isId(id)) && typeof filename === 'string' && !!filename
}

const isCopy = (value: unknown) =>
  value === undefined || typeof value === 'string'

const isProduct = (value: unknown) => {
  const { id, uri, name, productNumber } = Object(value)
  return isId(id) && [uri, name, productNumber].every(isCopy)
}

const isPercentage = (value: unknown) =>
  typeof value === 'number' && value >= 0 && value <= 100

const isPoint = (value: unknown) => {
  const { x, y, products } = Object(value)
  return isPercentage(x) && isPercentage(y) && isListOf(products, isId)
}

/** The look with the IDs of its products, or null when anything in it is wrong. */
function readIds(saved: unknown): Look<number> | null {
  const { format, view, image, products, points } = Object(saved)
  if (format !== 1 || (view !== 'list' && view !== 'points')) return null
  if (!isImage(image) || !isListOf(products, isProduct)) return null
  if (!isListOf(points, isPoint)) return null
  const listed: number[] = products.map(({ id }: { id: number }) => id)
  const placed = (points as Look<number>['points']).flatMap(
    (point) => point.products,
  )
  // Each one once, also when only a point has it.
  const all = [...new Set([...listed, ...placed])]
  return { view, image, products: all, points }
}

/** The IDs to ask Centra for, each one once, in parts. Without products, there are none. */
export function idsToAsk(
  saved: unknown,
  most = Number.POSITIVE_INFINITY,
): number[][] {
  const all = readIds(saved)?.products ?? []
  // Centra has no higher ones, and refuses the whole request because of one.
  const ids = all.filter((id) => id < 2 ** 31)
  const parts: number[][] = []
  while (ids.length > 0) parts.push(ids.splice(0, most))
  return parts
}

/** The look with the products that Centra gave, or null when there is none. */
export function readLook<Product extends { id: Id } | { product: Id }>(
  saved: unknown,
  products: readonly Product[],
): Look<Product> | null {
  const look = readIds(saved)
  if (!look) return null
  // The Checkout API calls the ID of a product `product`.
  const idOf = (one: Product) => Object(one).product ?? Object(one).id
  const byId = new Map(products.map((one) => [String(idOf(one)), one]))
  const find = (ids: number[]) =>
    [...new Set(ids)].flatMap((id) => byId.get(String(id)) ?? [])
  return {
    ...look,
    products: find(look.products),
    points: look.points
      .map(({ x, y, products }) => ({ x, y, products: find(products) }))
      .filter((point) => point.products.length > 0),
  }
}
