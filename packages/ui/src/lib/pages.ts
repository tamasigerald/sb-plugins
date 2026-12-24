import type { Page } from 'sb-centra-client'
import { type AskProxy, ProxyFailure } from './proxy'

/** The most that the proxy gives in one answer, and the highest ID it takes. */
export const MOST_ITEMS = 100
export const MOST_ID = 2 ** 31 - 1

/** How many pages are asked for at the same time. */
const AT_ONCE = 4
/** How many times a list is read when it changes meanwhile. */
const MOST_READS = 3

/** Reads some pages of a list, a few at a time. */
export const readPages = async <Answer>(
  read: (page: number) => Promise<Answer>,
  first: number,
  last: number,
): Promise<Answer[]> => {
  const pages: Answer[] = []
  for (let next = first; next <= last; next += AT_ONCE) {
    const count = Math.min(AT_ONCE, last - next + 1)
    const some = Array.from({ length: count }, (_, index) => read(next + index))
    pages.push(...(await Promise.all(some)))
  }
  return pages
}

/** What isn't a page comes from something that isn't the proxy. */
export const readPage = (answer: unknown): Page<unknown> => {
  const page = Object(answer) as Partial<Page<unknown>>
  const { items, total, lastPage } = page
  const isPage =
    Array.isArray(items) &&
    Number.isInteger(total) &&
    Number.isInteger(lastPage)
  if (!isPage) throw new ProxyFailure('url')
  return page as Page<unknown>
}

const readOnce = async <Item>(ask: AskProxy, path: string) => {
  const mark = path.includes('?') ? '&' : '?'
  const read = async (page: number) =>
    readPage(
      await ask(`${path}${mark}limit=${MOST_ITEMS}&page=${page}`),
    ) as Page<Item>
  const first = await read(1)
  const pages = [first, ...(await readPages(read, 2, first.lastPage))]
  return {
    items: pages.flatMap(({ items }) => items),
    // When it changes meanwhile, an item can be in no page.
    isWhole: pages.every(({ total }) => total === first.total),
  }
}

/**
 * Every item of a list of the proxy, such as `products?include=category`. It is
 * read again when it changes meanwhile, and then `isFresh` says that the items
 * didn't come from what the proxy remembers. The items aren't checked.
 */
export const readEveryPage = async <Item>(
  ask: AskProxy,
  path: string,
  isFresh: boolean,
): Promise<{ items: Item[]; isFresh: boolean }> => {
  const fresh = `${path}${path.includes('?') ? '&' : '?'}fresh=true`
  let answer = await readOnce<Item>(ask, isFresh ? fresh : path)
  let reads = 1
  for (; !answer.isWhole && reads < MOST_READS; reads++) {
    // The pages that the proxy remembers can be of different moments.
    answer = await readOnce<Item>(ask, fresh)
  }
  return { items: answer.items, isFresh: isFresh || reads > 1 }
}
