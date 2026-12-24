// The invented products of the demo of packages/ui, as the proxy would give them.
import type { Bundle, Category, Market, Product } from 'sb-centra-client'
import * as invented from 'ui/demo/products'

const toId = (names: string[], name: string) => names.indexOf(name) + 1

const markets = ['Norway', 'Switzerland']

const toMarket = (name: string): Market => ({ id: toId(markets, name), name })

const toCategory = (name: string): Category => ({
  id: toId(invented.categories, name),
  name: [name],
  uri: name.toLowerCase(),
})

const toUri = (name: string, id: number) =>
  `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id}`

const toProduct = (product: invented.Product, category: Category): Product => ({
  id: product.id,
  name: product.name,
  variant: product.variant,
  productNumber: product.number,
  uri: toUri(product.name, product.id),
  picture: product.picture ? { url: product.picture, alt: null } : null,
  hiddenInMarkets: (product.notIn ?? []).map(toMarket),
  bundleType: null,
  brand: { id: 1, name: 'Example Home', uri: 'example-home' },
  collection: { id: 1, name: 'All year', uri: 'all-year' },
  category,
  price: {
    value: Number(product.price.replace('€', '')),
    currency: 'EUR',
    formatted: product.price,
  },
})

/** In Centra a bundle is a product too, with sections of other products. */
export const demoBundles: Bundle[] = invented.bundles.map((bundle) => ({
  id: bundle.id,
  name: bundle.name,
  variant: null,
  productNumber: `BU-${bundle.id}`,
  uri: toUri(bundle.name, bundle.id),
  picture: bundle.sections[0]?.products[0]?.picture
    ? { url: bundle.sections[0].products[0].picture, alt: null }
    : null,
  hiddenInMarkets: (bundle.notIn ?? []).map(toMarket),
  bundleType: invented.isFixed(bundle) ? 'fixed' : 'flexible',
  category: toCategory(bundle.category),
  // What it costs depends on what the shopper chooses.
  price: null,
  sections: bundle.sections.map(({ id, products }) => ({
    id,
    quantity: 1,
    products: products.map((product) =>
      toProduct(product, toCategory(bundle.category)),
    ),
  })),
}))
