import type { Health } from 'sb-centra-proxy'
import {
  answerWith,
  demoBrands,
  demoCategories,
  demoCollections,
  demoProducts,
  findByIds,
  pageOf,
  searchProducts,
} from 'ui/demo/catalogue'
import type { AskProxy } from 'ui/lib/proxy'

const HEALTH: Health = {
  ok: true,
  problems: [],
  supports: {
    bundles: true,
    brands: true,
    collections: true,
    productMarkets: true,
    attributes: true,
    prices: true,
  },
}

/** What each path has, with what a query asks of it. */
const LISTS = new Map<string, (query: URLSearchParams) => { id: number }[]>([
  [
    '/products',
    (query: URLSearchParams) =>
      searchProducts(demoProducts, query).map((product) =>
        answerWith(product, query),
      ),
  ],
  ['/categories', () => demoCategories],
  ['/brands', () => demoBrands],
  ['/collections', () => demoCollections],
])

/** Answers inside the plugin, so the demo needs no proxy, no token and no Centra. */
export const demoProxy: AskProxy = async (path) => {
  const { pathname, searchParams } = new URL(path, 'https://demo.example.com')
  if (pathname === '/health') return HEALTH
  const items = LISTS.get(pathname)?.(searchParams)
  if (!items) throw new Error(`The demo has no ${pathname}`)
  const ids = searchParams.get('ids')
  return ids
    ? findByIds(items, ids.split(',').map(Number))
    : pageOf(items, searchParams)
}
