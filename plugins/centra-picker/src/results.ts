import {
  type Details,
  readItemsOf,
  type Shown,
  type Supports,
  supportedOf,
  toShown,
} from 'ui/lib/catalogue'
import { FACTS, type ItemType } from 'ui/lib/item-types'
import { readEveryPage, readPage, readPages } from 'ui/lib/pages'
import { detailsQuery } from 'ui/lib/product-details'
import { type AskProxy, problemOf } from 'ui/lib/proxy'

/** An item that can be picked. */
export type Result = { id: number } & Shown

/** How many are shown at first, and how many more each time. */
export const PAGE = 25

/** What the products can be filtered by, in this order. */
export const FILTERS = ['category', 'brand', 'collection'] as const
export type FilterType = (typeof FILTERS)[number]
/** The ID of each one that is chosen. */
export type Filters = { [type in FilterType]?: number }

/** The types whose names are all read, because the proxy can't search them. */
export type NamedType = Exclude<ItemType, 'product'>

const once = (items: Result[]) => [
  ...new Map(items.map((item) => [item.id, item])).values(),
]

const toResults = (type: ItemType, items: unknown[], show: string[] = []) =>
  readItemsOf({ items }).map(
    (item): Result => ({ id: item.id, ...toShown(type, item, show) }),
  )

export type ProductSearch = { search: string; filters: Filters }

export type Products = {
  items: Result[]
  /** Of the search, in all its pages. */
  total: number
  /** The pages that were read. */
  pages: number
}

type Asked = ProductSearch & {
  /** From 1. */
  first: number
  last: number
  isFresh: boolean
}

const readProductPages = async (
  ask: AskProxy,
  { search, filters, first, last, isFresh }: Asked,
  details: Details,
): Promise<Products> => {
  const query = detailsQuery(details)
  if (search) query.set('search', search)
  for (const type of FILTERS) {
    const id = filters[type]
    if (id) query.set(FACTS[type].route, String(id))
  }
  if (isFresh) query.set('fresh', 'true')
  query.set('limit', String(PAGE))
  const pages = await readPages(
    async (page) =>
      readPage(await ask(`${FACTS.product.route}?${query}&page=${page}`)),
    first,
    last,
  )
  return {
    // A product that moves to the next page meanwhile is in both.
    items: once(
      pages.flatMap(({ items }) => toResults('product', items, details.show)),
    ),
    total: pages.at(-1)?.total ?? 0,
    pages: last,
  }
}

/**
 * Some pages of the products of a search. What the connection doesn't have of
 * `show` and `pricelist` is left out. If it is still `unsupported`, it is one of
 * the filters.
 */
export const readProducts = async (
  ask: AskProxy,
  asked: Asked,
  details: Details,
  supports: Supports,
): Promise<Products> => {
  try {
    return await readProductPages(ask, asked, supportedOf(details, supports))
  } catch (reason) {
    if (problemOf(reason) !== 'unsupported') throw reason
    return readProductPages(ask, asked, { show: [] })
  }
}

/** Those of a next page after the ones that are there. */
export const withMore = (before: Products, more: Products): Products => ({
  ...more,
  items: once([...before.items, ...more.items]),
})

/** Every category, brand or collection, by name. */
export const readNames = async (
  ask: AskProxy,
  type: NamedType,
  isFresh: boolean,
): Promise<Result[]> => {
  const { items } = await readEveryPage(ask, FACTS[type].route, isFresh)
  return once(toResults(type, items)).sort((one, other) =>
    one.name.localeCompare(other.name),
  )
}
