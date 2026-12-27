import { idsToAsk } from './look'

type Id = number | string
type Product = { product: Id; name: string; uri: string }

/** Your client: it sends a POST and returns the answer. */
export type Request = (
  path: string,
  body: object,
) => Promise<{ products?: Product[] }>

/** Asks for each product of a look once. Without products, it sends no request. */
export async function readProducts(
  saved: unknown,
  request: Request,
): Promise<(Product & { id: Id })[]> {
  const [ids] = idsToAsk(saved)
  if (!ids) return []
  const body = { products: ids, limit: ids.length }
  const { products = [] } = await request('products', body)
  // With the `id` that the components take.
  return products.map((one) => ({ ...one, id: one.product }))
}
