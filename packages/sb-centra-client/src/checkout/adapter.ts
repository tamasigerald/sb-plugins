// The Checkout API is legacy: see docs/adr/0006-checkout-api-until-centra-retires-it.md.
// The README says how to remove it.
import type {
  Catalogue,
  PageQuery,
  ProductDetails,
  ProductFilter,
  ProductQuery,
  StoreSetting,
} from '../catalogue.ts'
import { CatalogueError } from '../error.ts'
import {
  checkIds,
  checkNumber,
  findByIds,
  inParts,
  type Result,
  readEveryPage,
  readMarketSetting,
  readPage,
} from '../lists.ts'
import type { Answer } from '../send.ts'
import {
  type CentraBrand,
  type CentraCategory,
  type CentraCollection,
  type CentraLanguage,
  type CentraMarket,
  type CentraPriceList,
  type CentraProduct,
  type CentraSection,
  inOrder,
  readId,
  type Surroundings,
  toBrand,
  toCategory,
  toCollection,
  toId,
  toIds,
  toList,
  toMarket,
  toProduct,
} from './answers.ts'
import { createRequest, type Fields } from './request.ts'

export type CheckoutOptions = {
  /** The URL of the Checkout API, such as "https://example.centra.com/api/checkout". */
  endpoint: string
  /** The API's shared secret, the only thing that can read several markets. */
  token: string
  /** The IDs of the markets that can be read. Every market without it. */
  markets?: number[]
  /** The code of the language of the names, such as "sv". Centra's default without it. */
  language?: string
  /** Called before each request to Centra. What it throws stops the reading, and isn't changed. */
  onRequest?: () => void
}

// Centra repeats some products and loses others between pages without an order.
const PRODUCT_ORDER = [
  { field: 'createdAt', order: 'desc' },
  { field: 'uri', order: 'asc' },
]

// Centra has the same names for them.
const FILTERS: ProductFilter[] = ['categories', 'brands', 'collections']

/** Stands for the answer about a bundle that Centra says it doesn't have. */
const NOTHING = {}

type Filters = Partial<Record<ProductFilter, number[]>>

const toFilters = (query: ProductQuery): Filters => {
  const filters: Filters = {}
  for (const key of FILTERS) {
    const ids = query[key] ?? []
    checkIds('An ID', ids)
    if (ids.length > 0) filters[key] = ids
  }
  return filters
}

/** The answer when no product can match. */
const NO_PRODUCTS = { products: [], productCount: 0 }

/**
 * The filters without the IDs that the store doesn't have. Centra refuses the
 * whole request because of one, and names them, as in "not found: 12 34".
 * `undefined` when that isn't all that it refuses.
 */
const withoutMissing = (sent: Filters, errors: Fields): Filters | undefined => {
  const left = { ...sent }
  for (const [field, reason] of Object.entries(errors)) {
    const key = FILTERS.find((name) => name === field)
    const ids = (key && sent[key]) ?? []
    const text = typeof reason === 'string' ? reason : ''
    const missing = /^not found: (.+)$/.exec(text)?.[1]?.split(/\D+/)
    const others = ids.filter((id) => !missing?.includes(String(id)))
    if (!key || others.length === ids.length) return undefined
    left[key] = others
  }
  return left
}

/** Fails when Centra only refuses filters that it doesn't know, or IDs of others. */
const checkFilters = (sent: Filters, errors: Fields, fail: Answer['fail']) => {
  const unknown = FILTERS.filter(
    (key) => sent[key] && errors[key] === 'unknown',
  )
  const others = Object.entries(errors).filter(
    ([field]) => !unknown.some((key) => key === field),
  )
  if (unknown.length > 0 && withoutMissing(sent, Object.fromEntries(others))) {
    throw fail(
      'unsupported',
      `Centra can't filter the products of this store by ${unknown.join(' or ')}`,
      { filters: unknown },
    )
  }
}

const checkDetails = ({ priceList }: ProductDetails) => {
  if (priceList !== undefined) {
    checkNumber('The ID of a price list', priceList)
  }
}

const toPagination = (page: number, limit: number, total: number) => {
  const lastPage = Math.max(1, Math.ceil(total / limit))
  return { currentPage: page, lastPage, hasNextPage: page < lastPage, total }
}

/** One page of a list that was read whole. */
const toPage = <Item>(
  items: Item[],
  { page, limit }: Required<PageQuery>,
): Result<Item> => ({
  items: items.slice((page - 1) * limit, page * limit),
  pagination: toPagination(page, limit, items.length),
})

const { compare } = new Intl.Collator('en')

/** Centra gives these lists in the order of its admin. */
const byName = <Item extends { id: number; name: string | string[] }>(
  items: Item[],
) =>
  items.toSorted(
    (a, b) => compare(String(a.name), String(b.name)) || a.id - b.id,
  )

export const createCheckoutCatalogue = (
  options: CheckoutOptions,
): Catalogue => {
  const request = createRequest(options)
  const markets = readMarketSetting(options.markets)
  const language = options.language || undefined

  // Centra takes one market or all of them. When there are several, their
  // products are chosen here from all of them.
  const onlyMarket = markets?.length === 1 ? markets[0] : undefined

  const isReadable = (item: CentraProduct) =>
    !markets ||
    (item.markets ? toIds(item.markets) : []).some(
      (id) => id && markets.includes(id),
    )

  /**
   * The products that match every filter, with any of its IDs. One that the store
   * doesn't have matches nothing, and the others still count.
   */
  const requestProducts = (body: Fields, filters: Filters): Promise<Fields> =>
    request('products', { ...body, ...filters }, ({ errors, fail, sent }) => {
      checkFilters(filters, errors, fail)
      const left = withoutMissing(filters, errors)
      if (!left) return undefined
      return Object.values(left).some((ids) => ids.length === 0)
        ? NO_PRODUCTS
        : requestProducts({ ...sent }, left)
    })

  const readProducts = async (
    where: { products?: number[]; search?: string },
    { page, limit }: Required<PageQuery>,
    filters: Filters = {},
  ): Promise<Result<CentraProduct>> => {
    const skipFirst = (page - 1) * limit
    const { products, productCount } = await requestProducts(
      {
        ...where,
        market: onlyMarket ?? 'all',
        pricelist: 'all',
        language,
        relatedProducts: 'skip',
        sortOrder: PRODUCT_ORDER,
        limit,
        skipFirst,
      },
      filters,
    )
    const list = toList<CentraProduct>(inOrder(products))
    if (
      typeof productCount !== 'number' ||
      (list.length === 0 && skipFirst < productCount)
    ) {
      throw new CatalogueError('unexpected', "Centra didn't return the list")
    }
    return {
      items: list
        // Centra says the markets of a product only when it is asked for all.
        .map((item) =>
          onlyMarket
            ? { ...item, markets: item.markets ?? [onlyMarket] }
            : item,
        )
        .filter(isReadable),
      pagination: toPagination(page, limit, productCount),
    }
  }

  /** Reads what is asked for of each product and isn't in its own answer. */
  const readSurroundings = async (
    details: ProductDetails,
  ): Promise<Surroundings> => {
    const id = details.priceList
    const [known, priceLists] = await Promise.all([
      request('markets'),
      id === undefined ? undefined : request('pricelists'),
    ])
    return {
      details,
      markets: toList<CentraMarket>(known.markets)
        .map(toMarket)
        .filter((market) => !markets || markets.includes(market.id)),
      priceList:
        id === undefined
          ? undefined
          : {
              id,
              currency: toList<CentraPriceList>(priceLists?.pricelists).find(
                ({ pricelist }) => readId(pricelist) === id,
              )?.currency?.currency,
            },
    }
  }

  const readCategories = async () => {
    // Each market has its own, and without a market Centra gives them all.
    const answers = await Promise.all(
      (markets ?? [undefined]).map((market) =>
        request('categories', { market, language }),
      ),
    )
    const all = answers.flatMap(({ categories }) =>
      toList<CentraCategory>(categories).map(toCategory),
    )
    return byName([...new Map(all.map((item) => [item.id, item])).values()])
  }

  /**
   * Keeps the brands or the collections of the products that can be read. Without
   * this, a catalogue with `markets` would offer those of every other market.
   */
  const onlyUsed = async <Item extends { id: number; name: string }>(
    field: 'brand' | 'collection',
    items: Promise<Item[]>,
  ) => {
    // Centra doesn't say the markets of a brand or of a collection.
    const [all, products] = await Promise.all([
      items,
      markets && readEveryPage((page) => readProducts({}, page)),
    ])
    const used =
      products && new Set(products.map((item) => readId(item[field])))
    return byName(used ? all.filter(({ id }) => used.has(id)) : all)
  }

  const readBrands = () =>
    onlyUsed(
      'brand',
      request('brands').then(({ brands }) =>
        toList<CentraBrand>(brands).map(toBrand),
      ),
    )

  const readCollections = () =>
    onlyUsed(
      'collection',
      request('collections').then(({ collections }) =>
        toList<CentraCollection>(collections).map(toCollection),
      ),
    )

  return {
    supports: {
      bundles: true,
      brands: true,
      collections: true,
      productMarkets: true,
      // Centra mixes them with the product's own fields, under names that don't
      // tell them apart, and gives a choice without the text that a person reads.
      attributes: false,
      prices: true,
    },

    async products(query: ProductQuery = {}) {
      const filters = toFilters(query)
      checkDetails(query)
      const where = { search: query.search?.trim() || undefined }
      return readPage(query, async (page) => {
        const [surroundings, { items, pagination }] = await Promise.all([
          readSurroundings(query),
          markets && !onlyMarket
            ? readEveryPage((part) => readProducts(where, part, filters)).then(
                (all) => toPage(all, page),
              )
            : readProducts(where, page, filters),
        ])
        return {
          items: items.map((item) => toProduct(item, surroundings)),
          pagination,
        }
      })
    },

    async categories(query = {}) {
      return readPage(query, async (page) =>
        toPage(await readCategories(), page),
      )
    },

    async brands(query = {}) {
      return readPage(query, async (page) => toPage(await readBrands(), page))
    },

    async collections(query = {}) {
      return readPage(query, async (page) =>
        toPage(await readCollections(), page),
      )
    },

    async productsById(ids, details = {}) {
      checkDetails(details)
      return findByIds(ids, async (wanted) => {
        const [surroundings, items] = await Promise.all([
          readSurroundings(details),
          inParts((page, products) => readProducts({ products }, page))(wanted),
        ])
        return items.map((item) => toProduct(item, surroundings))
      })
    },

    // Centra can't filter these by ID, so all of them are read.
    async categoriesById(ids) {
      return findByIds(ids, readCategories)
    },

    async brandsById(ids) {
      return findByIds(ids, readBrands)
    },

    async collectionsById(ids) {
      return findByIds(ids, readCollections)
    },

    async bundle(id, details = {}) {
      checkNumber('The ID of a bundle', id)
      checkDetails(details)
      const [surroundings, answer] = await Promise.all([
        readSurroundings(details),
        request(
          `bundles/${id}`,
          {
            // Also with one market. Centra doesn't take the products of another
            // one out of the sections, so its markets have to be in the answer.
            market: 'all',
            pricelist: 'all',
            language,
            includeSectionProducts: true,
          },
          // Any other refusal says nothing of whether the store has the bundle.
          ({ status, errors }) =>
            status === 404 &&
            errors.bundle === 'not found' &&
            Object.keys(errors).length === 1
              ? NOTHING
              : undefined,
        ),
      ])
      if (answer === NOTHING) return null
      const { bundle, sectionProducts } = answer
      if (
        typeof bundle !== 'object' ||
        bundle === null ||
        Array.isArray(bundle)
      ) {
        throw new CatalogueError(
          'unexpected',
          "Centra didn't return the bundle",
        )
      }
      const item = bundle as CentraProduct
      const { type, sections } = item.bundleInfo ?? {}
      if (!type || !isReadable(item)) return null

      const products = new Map(
        toList<CentraProduct>(sectionProducts).map((product) => [
          readId(product.product),
          product,
        ]),
      )
      return {
        ...toProduct(item, surroundings),
        bundleType: type,
        sections: toList<CentraSection>(inOrder(sections)).map(
          ({ section, quantity, products: inside }) => ({
            id: toId(section),
            quantity,
            products: toIds(inOrder(inside ?? []))
              // One that Centra doesn't describe keeps its place, with only its ID.
              .map((id) => products.get(id) ?? { product: toId(id) })
              .filter(isReadable)
              .map((product) => toProduct(product, surroundings)),
          }),
        ),
      }
    },

    async unknownSettings() {
      const [marketsAnswer, languagesAnswer] = await Promise.all([
        markets && request('markets'),
        language && request('languages'),
      ])
      const unknown: StoreSetting[] = []
      if (markets && marketsAnswer) {
        const known = toList<CentraMarket>(marketsAnswer.markets).map(toMarket)
        if (markets.some((id) => !known.some((market) => market.id === id))) {
          unknown.push('markets')
        }
      }
      if (language && languagesAnswer) {
        // Centra takes the code with capital letters too.
        const code = language.toLowerCase()
        const known = toList<CentraLanguage>(languagesAnswer.languages)
        if (!known.some((item) => item.language?.toLowerCase() === code)) {
          unknown.push('language')
        }
      }
      return unknown
    },
  }
}
