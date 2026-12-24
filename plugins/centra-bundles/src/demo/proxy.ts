import type { Bundle, Product } from 'sb-centra-client'
import type { Health } from 'sb-centra-proxy'
import { answerWith, demoBundles, findByIds, pageOf } from 'ui/demo/catalogue'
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

const findBundle = (id: number, query: URLSearchParams): Bundle => {
  const bundle = demoBundles.find((one) => one.id === id)
  if (!bundle) throw new ProxyFailure('gone')
  return {
    ...bundle,
    sections: bundle.sections.map((section) => ({
      ...section,
      products: section.products.map((product) => answerWith(product, query)),
    })),
  }
}

/** Answers inside the plugin, so the demo needs no proxy, no token and no Centra. */
export const demoProxy: AskProxy = async (path) => {
  const { pathname, searchParams } = new URL(path, 'https://demo.example.com')
  if (pathname === '/health') return HEALTH
  if (pathname === '/products') {
    const ids = searchParams.get('ids')
    return ids
      ? findByIds(products, ids.split(',').map(Number))
      : pageOf(products, searchParams)
  }
  const [, bundle] = /^\/bundles\/(\d+)$/.exec(pathname) ?? []
  if (bundle) return findBundle(Number(bundle), searchParams)
  throw new Error(`The demo has no ${pathname}`)
}
