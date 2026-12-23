// Centra's Checkout API, answering from the invented store. It has the shapes
// that Centra publishes (https://demo-docs.centra.com/api/checkout/swagger), and
// it repeats what issues #16 and #18 found on a real store. It refuses a path, a
// method or a field that isn't in them, so a wrong request fails here too.
import {
  type Store,
  type StoreAttribute,
  type StoreProduct,
  store,
} from './store.ts'

type Sort = { field: string; order?: 'asc' | 'desc' }
type Body = {
  language?: string
  market?: number | 'all'
  pricelist?: number | 'all'
  search?: string
  products?: (number | string)[]
  categories?: number[]
  brands?: number[]
  collections?: number[]
  sortOrder?: Sort[]
  limit?: number
  skipFirst?: number
}

/** Fails a request with the status and the errors that Centra gives. */
class Refusal {
  readonly status: number
  readonly errors: Record<string, string>
  constructor(status: number, errors: Record<string, string>) {
    this.status = status
    this.errors = errors
  }
}

/** The session token that Centra puts in every answer. With `API-token: none`, it has none. */
const SESSION = { token: null }

const SCOPE = ['language', 'market', 'pricelist']
const FIELDS = {
  products: [
    ...SCOPE,
    ...['search', 'products', 'categories', 'brands', 'collections'],
    ...['sortOrder', 'limit', 'skipFirst', 'relatedProducts'],
  ],
  bundles: [...SCOPE, 'includeSectionProducts'],
  categories: SCOPE,
}

/** A market that the store doesn't have has nothing, and the real store doesn't refuse it. */
const isSoldIn = (item: { markets: number[] }, market?: number | 'all') =>
  market === 'all' || market === undefined || item.markets.includes(market)

const FILTERS = {
  categories: 'category',
  brands: 'brand',
  collections: 'collection',
} as const

type Filter = keyof typeof FILTERS

/**
 * Centra documents the three, and the real store refused `brands`. A store that
 * has it is invented, and so is its answer for a brand that it doesn't have.
 */
const EVERY_FILTER: string[] = Object.keys(FILTERS)

const SORTED_BY: Record<string, (product: StoreProduct) => string> = {
  createdAt: (product) => product.createdAt,
  uri: (product) => product.uri,
}

const sortProducts = (products: StoreProduct[], sort: Sort[]) =>
  products.toSorted((a, b) => {
    for (const { field, order } of sort) {
      const value = SORTED_BY[field]
      if (!value) throw new Refusal(400, { sortOrder: 'invalid' })
      const difference = value(a).localeCompare(value(b))
      if (difference) return order === 'desc' ? -difference : difference
    }
    return 0
  })

const isCompleteOrder = (sort: Sort[]) =>
  Object.keys(SORTED_BY).every((key) => sort.some(({ field }) => field === key))

const money = (value: number) => `${value.toFixed(2)} EUR`

const toPrice = ({
  value,
  discounted = value,
}: {
  value: number
  discounted?: number
}) => ({
  price: money(discounted),
  priceAsNumber: discounted,
  priceBeforeDiscount: money(value),
  priceBeforeDiscountAsNumber: value,
  discountPercent: Math.round((1 - discounted / value) * 100),
  showAsOnSale: discounted < value,
  showAsNew: false,
})

/** Among the product's own fields, and a choice only has its value. */
const toAttribute = ({ key, elements }: StoreAttribute) => [
  key,
  Object.fromEntries(
    elements.map((element) => [
      element.key,
      'url' in element
        ? { type: element.kind, url: element.url }
        : element.value,
    ]),
  ),
]

const find = <T extends { id: number }>(items: T[], id?: number) =>
  items.find((item) => item.id === id)

/** An ID that isn't there is an empty text. */
const toText = (id?: number) => (id === undefined ? '' : String(id))

const toProduct = (store: Store, product: StoreProduct, body: Body) => {
  const brand = find(store.brands, product.brand)
  const collection = find(store.collections, product.collection)
  const category = find(store.categories, product.category)
  const { bundle } = product
  return {
    product: String(product.id),
    name:
      product.translations[body.language?.toLowerCase() ?? ''] ?? product.name,
    variantName: product.variant,
    sku: product.productNumber,
    uri: product.uri,
    brand: toText(brand?.id),
    brandName: brand?.name ?? '',
    brandUri: brand?.uri ?? '',
    collection: toText(collection?.id),
    collectionName: collection?.name ?? '',
    collectionUri: collection?.uri ?? '',
    category: toText(category?.id),
    categoryName: category?.name ?? [],
    categoryUri: category?.uri ?? '',
    categories: [],
    available: false,
    media: {
      small: product.pictures.map(({ url }) => `${url}?small`),
      standard: product.pictures.map(({ url }) => url),
    },
    mediaObjects: product.pictures.map(({ url, altText }, index) => ({
      media: String(index + 1),
      sources: { standard: [url] },
      attributes: [],
      altText: altText ?? '',
    })),
    ...(bundle && {
      // Centra also gives the bundle an ID of its own, which isn't the product's.
      bundleInfo: {
        bundle: product.id + 9000,
        type: bundle.type,
        priceType: 'static',
      },
    }),
    ...(body.market === 'all' && { markets: product.markets }),
    ...(body.pricelist === 'all' && {
      prices: Object.fromEntries(
        Object.entries(product.prices).map(([id, price]) => [
          id,
          toPrice(price),
        ]),
      ),
    }),
    ...Object.fromEntries(product.attributes.map(toAttribute)),
  }
}

/** What Centra says of each field that it can't use. All of them are in one answer. */
const findErrors = (store: Store, body: Body, known: string[]) => {
  const errors: Record<string, string> = {}
  for (const key of Object.keys(FILTERS) as Filter[]) {
    const missing = body[key]?.filter(
      (id) => !find<{ id: number }>(store[key], id),
    )
    if (missing?.length) errors[key] = `not found: ${missing.join(' ')}`
  }
  const code = body.language?.toLowerCase()
  if (code && !store.languages.some((item) => item.toLowerCase() === code)) {
    errors.language = 'not found'
  }
  for (const key of Object.keys(body)) {
    if (!known.includes(key)) errors[key] = 'unknown'
  }
  return errors
}

const listProducts = (store: Store, body: Body) => {
  const filters = (Object.keys(FILTERS) as Filter[]).filter((key) => body[key])
  const found = store.products.filter(
    (product) =>
      product.state === 'active' &&
      isSoldIn(product, body.market) &&
      (!body.products || body.products.map(Number).includes(product.id)) &&
      (!body.search ||
        product.name.toLowerCase().includes(body.search.toLowerCase())) &&
      filters.every((key) =>
        body[key]?.some((id) => id === product[FILTERS[key]]),
      ),
  )
  const { sortOrder = [], skipFirst = 0, limit = found.length } = body
  // Without a complete order, Centra repeats some products and loses others.
  const sorted = isCompleteOrder(sortOrder)
    ? sortProducts(found, sortOrder)
    : [...found.slice(skipFirst / limit + 1), ...found]
  return {
    products: sorted
      .slice(skipFirst, skipFirst + limit)
      .map((product) => toProduct(store, product, body)),
    productCount: found.length,
    // Always the same, and only custom attributes: it never says what was sent.
    filter: [{ field: 'care', values: [] }],
  }
}

const readBundle = (store: Store, id: number, body: Body) => {
  const product = find(store.products, id)
  if (product?.state !== 'active' || !product.bundle) {
    throw new Refusal(404, { bundle: 'not found' })
  }
  const answer = toProduct(store, product, body)
  const { sections } = product.bundle
  // Also the products that aren't in the market that was asked for.
  const inside = (ids: number[]) =>
    ids.flatMap((id) => {
      const item = find(store.products, id)
      return item && item.state !== 'inactive' ? [item] : []
    })
  return {
    bundle: {
      ...answer,
      bundleInfo: {
        ...answer.bundleInfo,
        sections: sections.map(({ id, quantity, products }) => ({
          section: id,
          quantity,
          products: inside(products).map((item) => item.id),
        })),
      },
    },
    // Each one once, and in no order.
    sectionProducts: inside([
      ...new Set(sections.flatMap(({ products }) => products)),
    ])
      .toSorted((a, b) => a.id - b.id)
      .map((item) => toProduct(store, item, body)),
  }
}

const listCategories = (store: Store, body: Body) => {
  if (body.market === 'all') throw new Refusal(406, { market: 'invalid' })
  return {
    // In the order of Centra's admin.
    categories: store.categories
      .filter((item) => isSoldIn(item, body.market))
      .toReversed()
      .map(({ id, name, uri }) => ({ category: String(id), name, uri })),
  }
}

const GET: Record<string, (store: Store) => object> = {
  brands: ({ brands }) => ({
    brands: brands
      .toReversed()
      .map(({ id, name, uri }) => ({ brand: String(id), name, uri })),
  }),
  collections: ({ collections }) => ({
    collections: collections
      .toReversed()
      .map(({ id, name, uri }) => ({ collection: String(id), name, uri })),
  }),
  markets: ({ markets }) => ({
    markets: markets.map(({ id, name }) => ({
      market: String(id),
      name,
      default: id === 1,
    })),
  }),
  languages: ({ languages }) => ({
    languages: languages.map((language) => ({
      language,
      name: language,
      default: false,
    })),
  }),
  pricelists: () => ({
    pricelists: [8, 9].map((id) => ({
      pricelist: String(id),
      name: `Price list ${id}`,
      default: id === 8,
      currency: { currency: 'EUR', suffix: ' EUR' },
    })),
  }),
}

const answer = async (request: Request, offered: string[]) => {
  const { pathname } = new URL(request.url)
  const [, path = '', id] =
    /^\/api\/checkout\/([a-z]+)(?:\/(\d+))?$/.exec(pathname) ?? []
  if (request.method === 'GET') {
    const read = GET[path]
    if (!read || id) throw new Refusal(404, { route: 'not found' })
    return read(store)
  }
  const known = FIELDS[path as keyof typeof FIELDS]
  if (request.method !== 'POST' || !known || (path === 'bundles') !== !!id) {
    throw new Refusal(404, { route: 'not found' })
  }
  const body = (await request.json()) as Body
  const errors = findErrors(
    store,
    body,
    known.filter((key) => !(key in FILTERS) || offered.includes(key)),
  )
  if (Object.keys(errors).length > 0) {
    const isUnknown = Object.values(errors).includes('unknown')
    throw new Refusal(isUnknown ? 400 : 404, errors)
  }
  if (path === 'products') return listProducts(store, body)
  if (path === 'bundles') return readBundle(store, Number(id), body)
  return listCategories(store, body)
}

export const answerCheckout = async (
  request: Request,
  { filters = EVERY_FILTER }: { filters?: string[] } = {},
): Promise<Response> => {
  try {
    return Response.json({ ...SESSION, ...(await answer(request, filters)) })
  } catch (error) {
    if (!(error instanceof Refusal)) throw error
    const { status, errors } = error
    return Response.json({ ...SESSION, errors }, { status })
  }
}
