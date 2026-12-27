import { idsToAsk, pickedItems, type Type } from './picked-items'

type Item<T extends Type> = {
  id: number
  name: T extends 'category' ? string[] | null : string
  uri: string
}
type Answer<Item> = {
  items: { list: Item[] | null; pagination?: { hasNextPage: boolean } } | null
}

/** Your client: it sends a query and returns the `data` of the answer. */
export type Request = <Item>(
  query: string,
  variables: object,
) => Promise<Answer<Item>>

// The most that Centra gives at once in session mode. It is 100 without a session.
const LIMIT = 40

// Add the fields that your store shows.
const QUERIES: Record<Type, string> = {
  product: `query ($ids: [Int!], $limit: Int!) {
    items: displayItems(where: { id: $ids }, limit: $limit) {
      list { id name uri }
    }
  }`,
  category: `query ($ids: [Int!], $limit: Int!) {
    items: categories(id: $ids, limit: $limit, sort: id_ASC) {
      list { id name uri }
    }
  }`,
  collection: `query ($ids: [Int!], $limit: Int!) {
    items: collections(ids: $ids, limit: $limit, sort: id_ASC) {
      list { id name uri }
    }
  }`,
  // It takes no IDs, so every brand is read.
  brand: `query ($page: Int!, $limit: Int!) {
    items: brands(page: $page, limit: $limit, sort: id_ASC) {
      list { id name uri }
      pagination { hasNextPage }
    }
  }`,
}

/** Asks Centra for what is picked. With nothing picked, it sends no request. */
export async function readPicked<T extends Type>(
  saved: unknown,
  type: T,
  request: Request,
): Promise<Item<T>[]> {
  const parts = idsToAsk(saved, type, LIMIT)
  if (parts.length === 0) return []
  const ask = (variables: object) =>
    request<Item<T>>(QUERIES[type], { ...variables, limit: LIMIT })

  const answers: Answer<Item<T>>[] = []
  if (type === 'brand') {
    for (let page = 1, hasMore = true; hasMore; page++) {
      const answer = await ask({ page })
      answers.push(answer)
      hasMore = answer.items?.pagination?.hasNextPage ?? false
    }
  } else {
    answers.push(...(await Promise.all(parts.map((ids) => ask({ ids })))))
  }
  const found = answers.flatMap(({ items }) => items?.list ?? [])
  return pickedItems(saved, type, found)
}
