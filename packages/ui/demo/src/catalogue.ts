// The invented store of the demo, as the proxy would give it. The demo mode of
// each plugin reads it.
import type {
  Attribute,
  Brand,
  Bundle,
  Category,
  Collection,
  Found,
  Market,
  Page,
  Product,
} from 'sb-centra-client'
import * as invented from './data'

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

/** Items with IDs from 1, in this order. */
const named = (...names: string[]) =>
  names.map((name, index) => ({
    id: index + 1,
    name,
    uri: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  }))

export const demoBrands: Brand[] = named(
  'Example Home',
  'Example Studio',
  'Fjell & Holm Woodworks',
  'Tove Ceramics',
)

export const demoCollections: Collection[] = named(
  'All year',
  'Spring at the coast',
  'Winter 2026',
  'Everything for a first apartment, chosen by our stylists',
)

/** The ones of the products, and some under them. */
export const demoCategories: Category[] = [
  ...invented.categories.map(toCategory),
  ...[
    ['Living', 'Chairs'],
    ['Living', 'Lamps'],
    ['Kitchen', 'Plates and mugs'],
    ['Clothing', 'T-shirts'],
    ['Clothing', 'Made to last', 'Organic cotton', 'T-shirts with a boxy fit'],
  ].map((name, index) => ({
    id: 11 + index,
    name,
    uri: name.join('/').toLowerCase().replaceAll(' ', '-'),
  })),
]

/** Who makes it, by the first word of its name. */
const MAKERS: Record<string, number> = {
  Everyday: 1,
  Loose: 1,
  Holm: 2,
  Fjell: 2,
  Tove: 3,
}
/** When it is sold, by its colour. The last collection has no products yet. */
const SEASONS: Record<string, number> = { Sky: 1, Sand: 1, Ink: 2, Plum: 2 }

const brandOf = ({ name }: invented.Product) =>
  demoBrands[MAKERS[name.split(' ')[0] ?? ''] ?? 0]
const collectionOf = ({ variant }: invented.Product) =>
  demoCollections[SEASONS[variant] ?? 0]

const toProduct = (product: invented.Product, category: Category): Product => ({
  id: product.id,
  name: product.name,
  variant: product.variant,
  productNumber: product.number,
  uri: toUri(product.name, product.id),
  picture: product.picture ? { url: product.picture, alt: null } : null,
  hiddenInMarkets: (product.notIn ?? []).map(toMarket),
  bundleType: null,
  brand: brandOf(product),
  collection: collectionOf(product),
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

const inBundles = demoBundles.flatMap(({ sections }) =>
  sections.flatMap(({ products }) => products),
)

/** Every product once: the ones in the bundles, and the bundles. */
export const demoProducts: Product[] = [
  ...new Map(
    [
      ...demoBundles.map(({ sections: _, ...bundle }): Product => bundle),
      ...inBundles,
    ]
      // The first one of each ID has the hard cases.
      .toReversed()
      .map((product) => [product.id, product]),
  ).values(),
].toReversed()

/** The category under another one that a product is in, by what it is. */
const SHELVES: Record<string, number> = {
  CH: 11,
  LA: 12,
  MU: 13,
  PL: 13,
  SH: 14,
}

const isIn = (product: Product, category: number) =>
  product.category?.id === category ||
  SHELVES[product.productNumber.slice(0, 2)] === category

/** The products of a search and its filters, which the proxy asks Centra for. */
export const searchProducts = (products: Product[], query: URLSearchParams) => {
  const words = query.get('search')?.trim().toLowerCase() ?? ''
  const matches = (name: string, has: (id: number) => boolean) => {
    const ids = query.get(name)?.split(',').map(Number)
    return !ids || ids.some(has)
  }
  return products.filter(
    (product) =>
      [product.name, product.variant, product.productNumber]
        .join(' ')
        .toLowerCase()
        .includes(words) &&
      matches('categories', (id) => isIn(product, id)) &&
      matches('brands', (id) => product.brand?.id === id) &&
      matches('collections', (id) => product.collection?.id === id),
  )
}

const attributeOf = (name: string): Attribute => ({
  name,
  elements: [{ key: 'text', value: 'Example' }],
})

/** As the proxy, it gives of a product only what is asked for. */
export const answerWith = (
  { brand, collection, category, price, ...product }: Product,
  query: URLSearchParams,
): Product => {
  const include = query.get('include')?.split(',') ?? []
  const attributes = query.get('attributes')?.split(',').map(attributeOf)
  return {
    ...product,
    ...(include.includes('brand') && { brand }),
    ...(include.includes('collection') && { collection }),
    ...(include.includes('category') && { category }),
    ...(attributes && { attributes }),
    ...(query.has('priceList') && { price }),
  }
}

export const pageOf = <Item>(
  items: Item[],
  query: URLSearchParams,
): Page<Item> => {
  const page = Number(query.get('page') ?? 1)
  const limit = Number(query.get('limit') ?? 20)
  return {
    items: items.slice((page - 1) * limit, page * limit),
    page,
    lastPage: Math.ceil(items.length / limit),
    total: items.length,
  }
}

export const findByIds = <Item extends { id: number }>(
  items: Item[],
  ids: number[],
): Found<Item> => ({
  items: ids.flatMap((id) => items.find((one) => one.id === id) ?? []),
  missing: ids.filter((id) => !items.some((one) => one.id === id)),
})
