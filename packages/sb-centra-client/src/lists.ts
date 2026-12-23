// How a catalogue answers with pages and with lists of IDs, whichever API it reads.
import type { Found, Page, PageQuery } from './catalogue.ts'

/** The most items that a page can have. */
export const MOST_ITEMS = 100

/** How many times a list is read when it changes meanwhile. */
const MOST_READS = 3

/**
 * The highest number that the Storefront API takes: a GraphQL `Int` has 32 bits.
 * Every adapter refuses the same IDs.
 */
const MOST_INT = 2 ** 31 - 1

export const checkNumber = (name: string, value: number, most = MOST_INT) => {
  if (!Number.isInteger(value) || value < 1 || value > most) {
    throw new RangeError(`${name} must be a whole number from 1 to ${most}`)
  }
}

export const checkIds = (name: string, ids: number[]) => {
  for (const id of ids) checkNumber(name, id)
}

/** A copy of the markets that a catalogue may read. `undefined` is all of them. */
export const readMarketSetting = (markets?: number[]) => {
  if (!markets) return undefined
  checkIds('The ID of a market', markets)
  if (markets.length === 0) {
    throw new RangeError('The list of markets is empty. Leave it out for all')
  }
  return [...markets]
}

export type Pagination = {
  currentPage: number
  lastPage: number
  hasNextPage: boolean
  total: number
}

export type Result<Item> = { items: Item[]; pagination: Pagination }
export type ReadPage<Item> = (
  page: Required<PageQuery>,
) => Promise<Result<Item>>

export const readPage = async <Item>(
  { page = 1, limit = 20 }: PageQuery,
  read: ReadPage<Item>,
): Promise<Page<Item>> => {
  checkNumber('The page', page)
  checkNumber('The limit', limit, MOST_ITEMS)
  const { items, pagination } = await read({ page, limit })
  return {
    items,
    page: pagination.currentPage,
    lastPage: pagination.lastPage,
    total: pagination.total,
  }
}

/**
 * When the total changes while the pages are read, an item can move to a page
 * that was already read and seem missing. The list is then read again.
 */
export const readEveryPage = async <Item>(
  read: ReadPage<Item>,
  attempts = MOST_READS,
): Promise<Item[]> => {
  const all: Item[] = []
  let total: number | undefined
  for (let page = 1; ; page++) {
    const { items, pagination } = await read({ page, limit: MOST_ITEMS })
    total ??= pagination.total
    if (pagination.total !== total && attempts > 1) {
      return readEveryPage(read, attempts - 1)
    }
    all.push(...items)
    // A page after the last one is empty and has no next page. The Storefront
    // API's schema also allows another page than the one asked for, without end.
    if (!pagination.hasNextPage || pagination.currentPage !== page) return all
  }
}

export const findByIds = async <Item extends { id: number }>(
  ids: number[],
  read: (ids: number[]) => Promise<Item[]>,
): Promise<Found<Item>> => {
  checkIds('An ID', ids)
  const wanted = [...new Set(ids)]
  const found = new Map<number, Item>()
  // Without IDs, Centra would return everything.
  if (wanted.length > 0) {
    for (const item of await read(wanted)) found.set(item.id, item)
  }
  return {
    items: wanted.flatMap((id) => found.get(id) ?? []),
    missing: wanted.filter((id) => !found.has(id)),
  }
}

/** Reads the items with these IDs, as many at a time as Centra returns at once. */
export const inParts =
  <Item>(
    read: (page: Required<PageQuery>, ids: number[]) => Promise<Result<Item>>,
  ) =>
  async (ids: number[]): Promise<Item[]> => {
    const all: Item[] = []
    for (let start = 0; start < ids.length; start += MOST_ITEMS) {
      const part = ids.slice(start, start + MOST_ITEMS)
      all.push(...(await readEveryPage((page) => read(page, part))))
    }
    return all
  }
