import { idsToAsk } from './look'

type Product = { id: number; name: string; uri: string }
type Answer = { displayItems: { list: Product[] | null } | null }

/** Your client: it sends a query and returns the `data` of the answer. */
export type Request = (query: string, variables: object) => Promise<Answer>

// The most that Centra gives at once in session mode. It is 100 without a session.
const LIMIT = 40

// Add the fields that your store shows.
const QUERY = `query ($ids: [Int!], $limit: Int!) {
  displayItems(where: { id: $ids }, limit: $limit) {
    list { id name uri }
  }
}`

/** Asks for each product of a look once. Without products, it sends no request. */
export async function readProducts(
  saved: unknown,
  request: Request,
): Promise<Product[]> {
  const answers = await Promise.all(
    idsToAsk(saved, LIMIT).map((ids) => request(QUERY, { ids, limit: LIMIT })),
  )
  return answers.flatMap(({ displayItems }) => displayItems?.list ?? [])
}
