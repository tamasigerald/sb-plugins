import type { Bundle, BundleType, Found, Product } from 'sb-centra-client'
import { MOST_ID, MOST_ITEMS, readEveryPage } from 'ui/lib/pages'
import { detailsQuery } from 'ui/lib/product-details'
import { type AskProxy, ProxyFailure, problemOf } from 'ui/lib/proxy'
import type { Options } from './options'

/** A bundle as the list has it. Only the bundle alone has its sections. */
export type ListedBundle = Product & { bundleType: BundleType }

type Asked = {
  /** The bundles that have an order, which have to be found or be missing. */
  savedIds: number[]
  /** Asks Centra again, and not what the proxy remembers. */
  isFresh: boolean
}

const itemsOf = (answer: Partial<Found<Product>>) => {
  if (!Array.isArray(answer.items)) throw new ProxyFailure('url')
  return answer.items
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
  const products = await readEveryPage<Product>(
    ask,
    'products?include=category',
    isFresh,
  )
  const end = products.isFresh ? '&fresh=true' : ''

  const found = new Map<number, ListedBundle>()
  const keep = (items: Product[]) => {
    for (const { bundleType, ...product } of items) {
      if (bundleType) found.set(product.id, { ...product, bundleType })
    }
  }
  keep(products.items)
  const lost = savedIds.filter((id) => !found.has(id) && id <= MOST_ID)
  for (let start = 0; start < lost.length; start += MOST_ITEMS) {
    const ids = lost.slice(start, start + MOST_ITEMS).join()
    const answer = await ask(`products?include=category&ids=${ids}${end}`)
    keep(itemsOf(answer as Found<Product>))
  }
  return [...found.values()]
}

/** The path of a bundle, with what the installer wants to see of each product. */
export const pathOf = (
  id: number,
  options: Pick<Options, 'show' | 'priceList'>,
) => `bundles/${id}?${detailsQuery(options)}`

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
