import type {
  Catalogue,
  Feature,
  Found,
  Page,
  PageQuery,
  ProductDetails,
} from 'sb-centra-client'
import {
  anyOf,
  attributes,
  ids,
  MOST_ITEMS,
  readParameter,
  readQuery,
  search,
  wholeNumber,
  yes,
} from './parameters.ts'

/** What a request asks of a catalogue, once its parameters are right. */
export type Question = {
  /** The same for two requests that have the same answer. */
  key: string
  /** How long the answer can be remembered. */
  seconds: number
  /** Whether the answer has to come from Centra. */
  fresh: boolean
  /** What Centra's API has to support. */
  needs: Feature[]
  /** `null` when Centra doesn't have it. */
  read: (catalogue: Catalogue) => Promise<object | null>
}

const MINUTE = 60

const FRESH = { fresh: yes }
const PAGE = { page: wholeNumber(), limit: wholeNumber(MOST_ITEMS) }
const FILTERS = { categories: ids, brands: ids, collections: ids }
const DETAILS = {
  include: anyOf('brand', 'collection', 'category'),
  attributes,
  priceList: wholeNumber(),
}

type DetailValues = {
  include: ('brand' | 'collection' | 'category')[]
  attributes: string[]
  priceList: number
}

const toDetails = ({
  include = [],
  attributes,
  priceList,
}: Partial<DetailValues>): ProductDetails => ({
  brand: include.includes('brand'),
  collection: include.includes('collection'),
  category: include.includes('category'),
  attributes,
  priceList,
})

const needsOf = ({
  brand,
  collection,
  attributes,
  priceList,
}: ProductDetails): Feature[] => [
  ...(brand ? (['brands'] as const) : []),
  ...(collection ? (['collections'] as const) : []),
  ...(attributes ? (['attributes'] as const) : []),
  ...(priceList ? (['prices'] as const) : []),
]

type Read = Question['read']

const toQuestion = (
  route: string,
  seconds: number,
  { fresh = false, ...values }: { fresh?: boolean },
  needs: Feature[],
  read: Read,
): Question => ({
  // The values are in the order of the parameters, not in the one of the URL.
  key: `${route} ${JSON.stringify(values)}`,
  seconds,
  fresh,
  needs: [...new Set(needs)],
  read,
})

const toProductsQuestion = (query: URLSearchParams) => {
  if (query.has('ids')) {
    const values = readQuery(query, { ids, ...DETAILS, ...FRESH })
    const details = toDetails(values)
    return toQuestion(
      'products',
      MINUTE,
      values,
      needsOf(details),
      (catalogue) => catalogue.productsById(values.ids ?? [], details),
    )
  }
  const values = readQuery(query, {
    search,
    ...FILTERS,
    ...PAGE,
    ...DETAILS,
    ...FRESH,
  })
  const { search: text, categories, brands, collections, page, limit } = values
  const details = toDetails(values)
  const needs = [
    ...needsOf(details),
    ...(brands ? (['brands'] as const) : []),
    ...(collections ? (['collections'] as const) : []),
  ]
  return toQuestion('products', MINUTE, values, needs, (catalogue) =>
    catalogue.products({
      search: text,
      categories,
      brands,
      collections,
      page,
      limit,
      ...details,
    }),
  )
}

const toBundleQuestion = (query: URLSearchParams, text: string) => {
  const id = readParameter('id', wholeNumber(), text)
  const values = readQuery(query, { ...DETAILS, ...FRESH })
  const details = toDetails(values)
  const needs: Feature[] = ['bundles', ...needsOf(details)]
  return toQuestion(`bundles/${id}`, MINUTE, values, needs, (catalogue) =>
    catalogue.bundle(id, details),
  )
}

/** Categories, brands and collections change less than products. */
const toItemsQuestion =
  (
    route: string,
    needs: Feature[],
    readPage: (
      catalogue: Catalogue,
      query: PageQuery,
    ) => Promise<Page<unknown>>,
    readById: (catalogue: Catalogue, ids: number[]) => Promise<Found<unknown>>,
  ) =>
  (query: URLSearchParams) => {
    if (query.has('ids')) {
      const values = readQuery(query, { ids, ...FRESH })
      return toQuestion(route, 5 * MINUTE, values, needs, (catalogue) =>
        readById(catalogue, values.ids ?? []),
      )
    }
    const values = readQuery(query, { ...PAGE, ...FRESH })
    const { page, limit } = values
    return toQuestion(route, 5 * MINUTE, values, needs, (catalogue) =>
      readPage(catalogue, { page, limit }),
    )
  }

const LISTS = new Map<string, (query: URLSearchParams) => Question>([
  ['products', toProductsQuestion],
  [
    'categories',
    toItemsQuestion(
      'categories',
      [],
      (catalogue, query) => catalogue.categories(query),
      (catalogue, ids) => catalogue.categoriesById(ids),
    ),
  ],
  [
    'brands',
    toItemsQuestion(
      'brands',
      ['brands'],
      (catalogue, query) => catalogue.brands(query),
      (catalogue, ids) => catalogue.brandsById(ids),
    ),
  ],
  [
    'collections',
    toItemsQuestion(
      'collections',
      ['collections'],
      (catalogue, query) => catalogue.collections(query),
      (catalogue, ids) => catalogue.collectionsById(ids),
    ),
  ],
])

/** Reads the parameters of a request to this path. `undefined` when it doesn't exist. */
export const findRoute = (
  path: string,
): ((query: URLSearchParams) => Question) | undefined => {
  const bundle = /^bundles\/([^/]+)$/.exec(path)?.[1]
  return bundle === undefined
    ? LISTS.get(path)
    : (query) => toBundleQuestion(query, bundle)
}
