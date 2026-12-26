type Id = number | string
export type Type = 'product' | 'category' | 'brand' | 'collection'

/** An item of the story. All but the ID is there only with the option `save`. */
export type SavedItem = {
  id: number
  uri?: string
  name?: string
  productNumber?: string
}

const isText = (value: unknown) =>
  value === undefined || typeof value === 'string'

const isItem = (value: unknown) => {
  const { id, uri, name, productNumber } = Object(value)
  return (
    Number.isSafeInteger(id) &&
    id > 0 &&
    [uri, name, productNumber].every(isText)
  )
}

/** The items of the field, or none when anything in it is wrong. */
export function savedItems(saved: unknown, type: Type): SavedItem[] {
  const field = Object(saved)
  if (field.format !== 1 || field.type !== type) return []
  if (!Array.isArray(field.items) || !field.items.every(isItem)) return []
  const items: SavedItem[] = field.items
  const seen = new Set<number>()
  return items.filter(({ id }) => !seen.has(id) && seen.add(id))
}

/** The IDs to ask Centra for, in parts. With nothing picked, there are none. */
export function idsToAsk(
  saved: unknown,
  type: Type,
  most = Number.POSITIVE_INFINITY,
): number[][] {
  const ids = savedItems(saved, type)
    .map(({ id }) => id)
    // Centra has no higher ones, and refuses the whole request because of one.
    .filter((id) => id < 2 ** 31)
  const parts: number[][] = []
  while (ids.length > 0) parts.push(ids.splice(0, most))
  return parts
}

/** The items that Centra gave, in the editor's order. */
export function pickedItems<
  T extends Type,
  Item extends { id: Id } | Record<T, Id>,
>(saved: unknown, type: T, items: readonly Item[]): Item[] {
  // The Checkout API calls the ID of a product `product`, and so on.
  const idOf = (item: Item) => Object(item)[type] ?? Object(item).id
  const byId = new Map(items.map((item) => [String(idOf(item)), item]))
  return savedItems(saved, type).flatMap(({ id }) => byId.get(String(id)) ?? [])
}
