import type { Bundle, BundleType, Found, Page, Product } from 'sb-centra-client'
import type { Options } from './options'
import { type AskProxy, ProxyFailure, problemOf } from './proxy'

/** A bundle as the list has it. Only the bundle alone has its sections. */
export type ListedBundle = Product & { bundleType: BundleType }

/** The most that the proxy gives in one answer. */
const MOST_ITEMS = 100
const MOST_ID = 2 ** 31 - 1
/** How many times the products are read when they change meanwhile. */
const MOST_READS = 3
/** How many pages are asked for at the same time. */
const AT_ONCE = 4

type Asked = {
  /** The bundles that have an order, which have to be found or be missing. */
  savedIds: number[]
  /** Asks Centra again, and not what the proxy remembers. */
  isFresh: boolean
}

const itemsOf = (answer: Partial<Page<Product> | Found<Product>>) => {
  if (!Array.isArray(answer.items)) throw new ProxyFailure('url')
  return answer.items
}

const readProducts = async (ask: AskProxy, end: string) => {
  const read = async (page: number) => {
    const answer = (await ask(
      `products?include=category&limit=${MOST_ITEMS}&page=${page}${end}`,
    )) as Page<Product>
    return { ...answer, items: itemsOf(answer) }
  }
  const first = await read(1)
  const pages = [first]
  for (let next = 2; next <= first.lastPage; next += AT_ONCE) {
    const count = Math.min(AT_ONCE, first.lastPage - next + 1)
    const some = Array.from({ length: count }, (_, index) => read(next + index))
    pages.push(...(await Promise.all(some)))
  }
  return {
    products: pages.flatMap(({ items }) => items),
    // When it changes meanwhile, a product can be in no page.
    isWhole: pages.every(({ total }) => total === first.total),
  }
}

/**
 * Every bundle, the newest first. Centra can't list only the bundles, so every
 * product is read. The ones with an order that aren't there are asked for by
 * their ID, so that none seems missing by mistake.
 */
export const readBundles = async (
  ask: AskProxy,
  { savedIds, isFresh }: Asked,
): Promise<ListedBundle[]> => {
  const fresh = '&fresh=true'
  let end = isFresh ? fresh : ''
  let { products, isWhole } = await readProducts(ask, end)
  for (let reads = 1; !isWhole && reads < MOST_READS; reads++) {
    // The pages that the proxy remembers can be of different moments.
    end = fresh
    ;({ products, isWhole } = await readProducts(ask, end))
  }

  const found = new Map<number, ListedBundle>()
  const keep = (items: Product[]) => {
    for (const { bundleType, ...product } of items) {
      if (bundleType) found.set(product.id, { ...product, bundleType })
    }
  }
  keep(products)
  const lost = savedIds.filter((id) => !found.has(id) && id <= MOST_ID)
  for (let start = 0; start < lost.length; start += MOST_ITEMS) {
    const ids = lost.slice(start, start + MOST_ITEMS).join()
    const answer = await ask(`products?include=category&ids=${ids}${end}`)
    keep(itemsOf(answer as Found<Product>))
  }
  return [...found.values()]
}

const DETAILS = ['brand', 'collection', 'category']

/** The path of a bundle, with what the installer wants to see of each product. */
export const pathOf = (
  id: number,
  { show, priceList }: Pick<Options, 'show' | 'priceList'>,
) => {
  const query = new URLSearchParams()
  const details = show.filter((name) => DETAILS.includes(name))
  const attributes = show.filter((name) => !DETAILS.includes(name))
  if (details.length > 0) query.set('include', details.join())
  if (attributes.length > 0) query.set('attributes', attributes.join())
  if (priceList) query.set('priceList', String(priceList))
  return `bundles/${id}?${query}`
}

const hasId = (value: unknown) => Number.isSafeInteger(Object(value).id)

/** The one of this path, whole. */
const isBundleOf = (value: Partial<Bundle>, path: string): value is Bundle =>
  path.startsWith(`bundles/${value.id}?`) &&
  Array.isArray(value.sections) &&
  value.sections.every(
    (section) =>
      hasId(section) &&
      Array.isArray(section.products) &&
      section.products.every(hasId),
  )

const withoutAttributes = (path: string) => {
  const [start, search] = path.split('?')
  const query = new URLSearchParams(search)
  query.delete('attributes')
  return `${start}?${query}`
}

/** The Checkout API has no custom attributes, and still has the rest. */
const askBundle = async (ask: AskProxy, path: string, end: string) => {
  try {
    return await ask(path + end)
  } catch (reason) {
    const rest = withoutAttributes(path)
    if (problemOf(reason) !== 'unsupported' || rest === path) throw reason
    return ask(rest + end)
  }
}

/** A bundle with its sections and their products. Its path is from `pathOf`. */
export const readBundle = async (
  ask: AskProxy,
  path: string,
  isFresh: boolean,
): Promise<Bundle> => {
  const end = isFresh ? '&fresh=true' : ''
  const answer = Object(await askBundle(ask, path, end))
  if (!isBundleOf(answer, path)) throw new ProxyFailure('url')
  return answer
}
