import type { Found, Page, Product } from 'sb-centra-client'
import type { Health } from 'sb-centra-proxy'
import type { AskProxy } from '../proxy'
import { demoBundles } from './products'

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

/** As the proxy's list of products, which doesn't have the sections. */
const products = demoBundles.map(
  ({ sections: _, ...product }): Product => product,
)

const pageOf = (query: URLSearchParams): Page<Product> => {
  const page = Number(query.get('page') ?? 1)
  const limit = Number(query.get('limit') ?? 20)
  return {
    items: products.slice((page - 1) * limit, page * limit),
    page,
    lastPage: Math.ceil(products.length / limit),
    total: products.length,
  }
}

const findIds = (ids: number[]): Found<Product> => ({
  items: ids.flatMap((id) => products.find((one) => one.id === id) ?? []),
  missing: ids.filter((id) => !products.some((one) => one.id === id)),
})

/** Answers inside the plugin, so the demo needs no proxy, no token and no Centra. */
export const demoProxy: AskProxy = async (path) => {
  const { pathname, searchParams } = new URL(path, 'https://demo.example.com')
  if (pathname === '/health') return HEALTH
  if (pathname === '/products') {
    const ids = searchParams.get('ids')
    return ids ? findIds(ids.split(',').map(Number)) : pageOf(searchParams)
  }
  throw new Error(`The demo has no ${pathname}`)
}
