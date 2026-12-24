import type { Attribute, Bundle, Found, Page, Product } from 'sb-centra-client'
import type { Health } from 'sb-centra-proxy'
import { demoBundles } from 'ui/demo/catalogue'
import { type AskProxy, ProxyFailure } from 'ui/lib/proxy'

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

const attributeOf = (name: string): Attribute => ({
  name,
  elements: [{ key: 'text', value: 'Example' }],
})

/** As the proxy, it gives of each product only what is asked for. */
const findBundle = (id: number, query: URLSearchParams): Bundle => {
  const bundle = demoBundles.find((one) => one.id === id)
  if (!bundle) throw new ProxyFailure('gone')
  const include = query.get('include')?.split(',') ?? []
  const attributes = query.get('attributes')?.split(',').map(attributeOf)
  const toAnswer = ({
    brand,
    collection,
    category,
    price,
    ...product
  }: Product): Product => ({
    ...product,
    ...(include.includes('brand') && { brand }),
    ...(include.includes('collection') && { collection }),
    ...(include.includes('category') && { category }),
    ...(attributes && { attributes }),
    ...(query.has('priceList') && { price }),
  })
  return {
    ...bundle,
    sections: bundle.sections.map((section) => ({
      ...section,
      products: section.products.map(toAnswer),
    })),
  }
}

/** Answers inside the plugin, so the demo needs no proxy, no token and no Centra. */
export const demoProxy: AskProxy = async (path) => {
  const { pathname, searchParams } = new URL(path, 'https://demo.example.com')
  if (pathname === '/health') return HEALTH
  if (pathname === '/products') {
    const ids = searchParams.get('ids')
    return ids ? findIds(ids.split(',').map(Number)) : pageOf(searchParams)
  }
  const [, bundle] = /^\/bundles\/(\d+)$/.exec(pathname) ?? []
  if (bundle) return findBundle(Number(bundle), searchParams)
  throw new Error(`The demo has no ${pathname}`)
}
