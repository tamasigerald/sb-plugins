import type {
  Attribute,
  BundleType,
  Catalogue,
  Category,
  Market,
  PageQuery,
  Price,
  Product,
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
import type {
  CategoryFragment,
  BundleType as CentraBundleType,
  CustomSortInput,
  DisplayItemFilter,
  PaginationFragment,
  ProductFragment,
} from './generated/graphql.ts'
import {
  BrandsQuery,
  BundleQuery,
  CategoriesQuery,
  CollectionsQuery,
  ProductsQuery,
  SettingsQuery,
} from './queries.ts'
import { createRequest } from './request.ts'

export type StorefrontOptions = {
  /** The URL of the Storefront API. */
  endpoint: string
  /** The API's token in no-session mode, the only one that can read several markets. */
  token: string
  /** The IDs of the markets that can be read. Every market without it. */
  markets?: number[]
  /** The code of the language of the names, such as "sv". Centra's default without it. */
  language?: string
  /** Called before each request to Centra. What it throws stops the reading, and isn't changed. */
  onRequest?: () => void
}

// Centra repeats some products and loses others between pages without an order.
const PRODUCT_ORDER: CustomSortInput[] = [
  { key: 'CREATED_AT', order: 'DESC' },
  { key: 'URI', order: 'ASC' },
]

const NAME_ORDER: ('name_ASC' | 'id_ASC')[] = ['name_ASC', 'id_ASC']

const BUNDLE_TYPES: Record<CentraBundleType, BundleType> = {
  FIXED: 'fixed',
  FLEXIBLE: 'flexible',
}

const toCategory = ({ id, name, uri }: CategoryFragment): Category => ({
  id,
  name: name ?? [],
  uri,
})

const toAttribute = ({
  type,
  elements,
}: NonNullable<ProductFragment['attributes']>[number]): Attribute => ({
  name: type.name,
  elements: elements.flatMap((element) => {
    const value =
      'text' in element
        ? element.text
        : 'choice' in element
          ? element.choice.name
          : element.url
    return value === null ? [] : [{ key: element.key, value }]
  }),
})

const toPrice = (
  prices: NonNullable<ProductFragment['priceByPricelist']>,
  priceList?: number,
): Price | null => {
  // Campaigns can give each market its own price, but the list has only one.
  const price = prices.find(({ pricelist }) => pricelist.id === priceList)
    ?.priceByMarket[0]?.originalPrice
  return price
    ? {
        value: price.value,
        currency: price.currency.code,
        formatted: price.formatted,
      }
    : null
}

const toProduct = (
  item: ProductFragment,
  markets: Market[],
  details: ProductDetails,
): Product => {
  const picture = item.media[0]
  return {
    id: item.id,
    name: item.name,
    variant: item.productVariant.name || null,
    productNumber: item.productNumber,
    uri: item.uri,
    picture: picture ? { url: picture.source.url, alt: picture.altText } : null,
    hiddenInMarkets: markets.filter(
      ({ id }) => !item.markets.some((market) => market.id === id),
    ),
    bundleType: item.bundle ? BUNDLE_TYPES[item.bundle.type] : null,
    ...(details.brand && { brand: item.brand ?? null }),
    ...(details.collection && { collection: item.collection ?? null }),
    ...(details.category && {
      category: item.category ? toCategory(item.category) : null,
    }),
    ...(details.attributes && {
      attributes: (item.attributes ?? []).map(toAttribute),
    }),
    ...(details.priceList !== undefined && {
      price: toPrice(item.priceByPricelist ?? [], details.priceList),
    }),
  }
}

/** The variables of the `Product` fragment. */
const toProductVariables = (details: ProductDetails) => {
  if (details.priceList !== undefined) {
    checkNumber('The ID of a price list', details.priceList)
  }
  return {
    withBrand: details.brand ?? false,
    withCollection: details.collection ?? false,
    withCategory: details.category ?? false,
    // Centra returns every attribute when it gets an empty list of names.
    withAttributes: Boolean(details.attributes?.length),
    attributes: details.attributes ?? [],
    withPrice: details.priceList !== undefined,
  }
}

// Centra has the same names for them.
const FILTERS: ProductFilter[] = ['categories', 'brands', 'collections']

type Filter = { key: ProductFilter; values: string[] }

const toFilters = (query: ProductQuery): Filter[] =>
  FILTERS.flatMap((key) => {
    const ids = query[key] ?? []
    checkIds('An ID', ids)
    return ids.length > 0 ? [{ key, values: ids.map(String) }] : []
  })

/**
 * Centra ignores a filter that the store's API plugin doesn't have on, without an
 * error, and returns the products as if they matched it. Its answer says what it
 * applied.
 */
const checkFilters = (
  sent: Filter[],
  applied: { key: string; selectedValues: string[] }[] | null | undefined,
) => {
  const ignored = sent
    .filter(({ key, values }) => {
      const selected = applied?.find((filter) => filter.key === key)
      return !values.every((value) => selected?.selectedValues.includes(value))
    })
    .map(({ key }) => key)
  if (ignored.length > 0) {
    throw new CatalogueError(
      'unsupported',
      `Centra didn't filter the products by ${ignored.join(' or ')}. The store's API plugin may not have that filter on`,
      { filters: ignored },
    )
  }
}

/** Also the products that aren't in stock, and every variant. */
const inEveryState = (where: DisplayItemFilter): DisplayItemFilter => ({
  ...where,
  onlyAvailable: false,
  onlyPrimaryVariant: false,
})

type List<Item> = { list: Item[] | null; pagination: PaginationFragment }

/**
 * Centra can give `null` for a page without items: one after the last, or any
 * page when nothing matches. For another page it isn't an empty list, because
 * its items would seem missing.
 */
const checkList = <Item>(answer: List<Item> | null) => {
  const { list, pagination } = answer ?? {}
  if (pagination && list) return { list, pagination }
  if (
    pagination &&
    (pagination.total === 0 || pagination.currentPage > pagination.lastPage)
  ) {
    return { list: [], pagination }
  }
  throw new CatalogueError('unexpected', "Centra didn't return the list")
}

export const createStorefrontCatalogue = (
  options: StorefrontOptions,
): Catalogue => {
  const request = createRequest(options)
  const market = readMarketSetting(options.markets)
  const languageCode = options.language ? [options.language] : undefined

  const readProducts = async (
    where: { id?: number[]; search?: string },
    page: Required<PageQuery>,
    details: ProductDetails,
    filters: Filter[] = [],
  ): Promise<Result<Product>> => {
    const { displayItems, markets } = await request(ProductsQuery, {
      where: inEveryState({
        ...where,
        filters: filters.length > 0 ? filters : undefined,
      }),
      withFilters: filters.length > 0,
      sort: PRODUCT_ORDER,
      ...page,
      market,
      languageCode,
      ...toProductVariables(details),
    })
    const { list, pagination } = checkList(displayItems)
    checkFilters(filters, displayItems.filters)
    return {
      items: list.map((item) => toProduct(item, markets, details)),
      pagination,
    }
  }

  const readCategories = async (page: Required<PageQuery>, id?: number[]) => {
    const { categories } = await request(CategoriesQuery, {
      id,
      sort: NAME_ORDER,
      ...page,
      market,
      languageCode,
    })
    const { list, pagination } = checkList(categories)
    return { items: list.map(toCategory), pagination }
  }

  const readBrands = async (page: Required<PageQuery>, sort = NAME_ORDER) => {
    const { brands } = await request(BrandsQuery, {
      sort,
      ...page,
      market,
    })
    const { list, pagination } = checkList(brands)
    return { items: list, pagination }
  }

  const readCollections = async (page: Required<PageQuery>, ids?: number[]) => {
    const { collections } = await request(CollectionsQuery, {
      ids,
      sort: NAME_ORDER,
      ...page,
      market,
    })
    const { list, pagination } = checkList(collections)
    return { items: list, pagination }
  }

  return {
    supports: {
      bundles: true,
      brands: true,
      collections: true,
      productMarkets: true,
      attributes: true,
      prices: true,
    },

    async products(query: ProductQuery = {}) {
      const filters = toFilters(query)
      const search = query.search?.trim() || undefined
      return readPage(query, (page) =>
        readProducts({ search }, page, query, filters),
      )
    },

    async categories(query = {}) {
      return readPage(query, readCategories)
    },

    async brands(query = {}) {
      return readPage(query, readBrands)
    },

    async collections(query = {}) {
      return readPage(query, readCollections)
    },

    async productsById(ids, details = {}) {
      return findByIds(
        ids,
        inParts((page, id) => readProducts({ id }, page, details)),
      )
    },

    async categoriesById(ids) {
      return findByIds(ids, inParts(readCategories))
    },

    // Centra can't filter brands by ID, so all of them are read. In the order of
    // their IDs, one that is renamed meanwhile stays in its page.
    async brandsById(ids) {
      return findByIds(ids, () =>
        readEveryPage((page) => readBrands(page, ['id_ASC'])),
      )
    },

    async collectionsById(ids) {
      return findByIds(ids, inParts(readCollections))
    },

    async bundle(id, details = {}) {
      checkNumber('The ID of a bundle', id)
      const { displayItems, markets } = await request(BundleQuery, {
        where: inEveryState({ id: [id] }),
        sort: PRODUCT_ORDER,
        market,
        languageCode,
        ...toProductVariables(details),
      })
      const item = checkList(displayItems).list[0]
      if (!item?.bundle) return null
      return {
        ...toProduct(item, markets, details),
        bundleType: BUNDLE_TYPES[item.bundle.type],
        sections: item.bundle.sections.map(({ id, quantity, items }) => ({
          id,
          quantity,
          products: items.map((product) =>
            toProduct(product, markets, details),
          ),
        })),
      }
    },

    async unknownSettings() {
      const { languages, markets } = await request(SettingsQuery, { market })
      const unknown: StoreSetting[] = []
      if (market?.some((id) => !markets.some((known) => known.id === id))) {
        unknown.push('markets')
      }
      // Centra takes the code with capital letters too.
      const language = options.language?.toLowerCase()
      if (
        language &&
        !languages.some(({ code }) => code.toLowerCase() === language)
      ) {
        unknown.push('language')
      }
      return unknown
    },
  }
}
