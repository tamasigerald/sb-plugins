import { idsToAsk, pickedItems, type Type } from './picked-items'

type Id = number | string
type Item<T extends Type> = Record<T, Id> & {
  name: T extends 'category' ? string[] : string
  uri: string
}

/** Your client: a POST when there is a body, and a GET when there isn't. */
export type Request = <Answer>(path: string, body?: object) => Promise<Answer>

const PATHS = {
  product: 'products',
  category: 'categories',
  brand: 'brands',
  collection: 'collections',
} as const

/** Asks Centra for what is picked. With nothing picked, it sends no request. */
export async function readPicked<T extends Type>(
  saved: unknown,
  type: T,
  request: Request,
): Promise<Item<T>[]> {
  const [ids] = idsToAsk(saved, type)
  if (!ids) return []
  // Only products can be asked for by ID. The other lists come whole.
  const bodies: { [type in Type]?: object } = {
    product: { products: ids, limit: ids.length },
    category: {},
  }
  const path = PATHS[type]
  const answer = await request<Record<string, Item<T>[]>>(path, bodies[type])
  return pickedItems(saved, type, answer[path] ?? [])
}
