// Centra's Storefront API, answering from the invented store. It runs each query
// against the extract of Centra's schema, so a wrong field or argument fails here
// too, and it repeats what issue #16 found on a real store.
import { readFileSync } from 'node:fs'
import {
  buildSchema,
  defaultFieldResolver,
  getDirectiveValues,
  graphql,
  isObjectType,
} from 'graphql'
import { EXTRACT, NEEDS_MODE } from '../scripts/extract.ts'
import {
  type Store,
  type StoreAttribute,
  type StoreProduct,
  store,
} from './store.ts'

const schema = buildSchema(readFileSync(EXTRACT, 'utf8'))
const needsMode = schema.getDirective(NEEDS_MODE)
if (!needsMode) throw new Error(`The schema has no @${NEEDS_MODE}`)

/** The mode of the token. In a session, the lists aren't filtered by its market as Centra does. */
type Mode = 'NO_SESSION' | 'SESSION'

for (const type of Object.values(schema.getTypeMap()).filter(isObjectType)) {
  for (const field of Object.values(type.getFields())) {
    const needed =
      field.astNode && getDirectiveValues(needsMode, field.astNode)?.mode
    field.resolve = (source, args, mode: Mode, info) => {
      if (needed && needed !== mode) {
        throw new Error(`"${field.name}" needs a token in ${needed} mode`)
      }
      return defaultFieldResolver(source, args, mode, info)
    }
  }
}

const MOST_PER_PAGE = 100

type Scope = { market?: number[]; languageCode?: string[] }
type ListArguments = Scope & { page: number; limit: number }
type Sort = { key: string; order: 'ASC' | 'DESC' }
type Where = {
  id?: number[]
  search?: string
  filters?: { key: string; values: string[] }[]
}

const isSoldIn = (item: { markets: number[] }, market?: number[]) =>
  !market || item.markets.some((id) => market.includes(id))

const page = <T>(items: T[], { page, limit }: ListArguments) => {
  const size = Math.min(limit, MOST_PER_PAGE)
  const lastPage = Math.max(1, Math.ceil(items.length / size))
  return {
    list: items.slice((page - 1) * size, page * size),
    pagination: {
      // Also when it is after the last one.
      currentPage: page,
      lastPage,
      hasNextPage: page < lastPage,
      hasPreviousPage: page > 1,
      limit: size,
      total: items.length,
    },
    userErrors: [],
  }
}

const SORTED_BY: Record<string, (product: StoreProduct) => string> = {
  CREATED_AT: (product) => product.createdAt,
  URI: (product) => product.uri,
}

const sortProducts = (products: StoreProduct[], sort: Sort[]) =>
  products.toSorted((a, b) => {
    for (const { key, order } of sort) {
      const value = SORTED_BY[key]
      if (!value) throw new Error(`This server can't sort by ${key}`)
      const difference = value(a).localeCompare(value(b))
      if (difference) return order === 'ASC' ? difference : -difference
    }
    return 0
  })

// Without a complete order, Centra repeats some products and loses others.
const isCompleteOrder = (sort: Sort[]) =>
  ['CREATED_AT', 'URI'].every((key) => sort.some((by) => by.key === key))

const sortItems = <T extends { id: number; name: string | string[] }>(
  items: T[],
  sort: string[],
) => {
  if (!sort.some((by) => by.startsWith('id_'))) {
    throw new Error('Two items with the same name have no order')
  }
  return items.toSorted(
    (a, b) => String(a.name).localeCompare(String(b.name)) || a.id - b.id,
  )
}

const money = (value: number) => ({
  value,
  formatted: `${value.toFixed(2)} EUR`,
  currency: { code: 'EUR' },
})

const ELEMENT_TYPES = {
  text: 'AttributeStringElement',
  choice: 'AttributeChoiceElement',
  image: 'AttributeImageElement',
  file: 'AttributeFileElement',
}

const toAttribute = ({ key, elements }: StoreAttribute) => ({
  __typename: 'MappedAttribute',
  type: { name: key },
  elements: elements.map((element) => ({
    ...element,
    __typename: ELEMENT_TYPES[element.kind],
    ...(element.kind === 'choice' && {
      value: { name: element.name, value: element.value },
    }),
  })),
})

const find = <T extends { id: number }>(items: T[], id?: number) =>
  items.find((item) => item.id === id) ?? null

const toDisplayItem = (
  store: Store,
  product: StoreProduct,
  scope: Scope,
): object => ({
  id: product.id,
  name:
    // Centra takes the code with capital letters too, and gives the default name
    // for a language that it doesn't have, without an error.
    product.translations[scope.languageCode?.[0]?.toLowerCase() ?? ''] ??
    product.name,
  uri: product.uri,
  productNumber: product.productNumber,
  productVariant: { name: product.variant },
  media: product.pictures.map(({ url, altText }) => ({
    altText,
    source: { url },
  })),
  markets: store.markets.filter(({ id }) => product.markets.includes(id)),
  brand: find(store.brands, product.brand),
  collection: find(store.collections, product.collection),
  category: find(store.categories, product.category),
  // Without keys, Centra returns every attribute.
  attributes: ({ keys }: { keys: string[] }) =>
    product.attributes
      .filter(({ key }) => keys.length === 0 || keys.includes(key))
      .map(toAttribute),
  price: null,
  priceByPricelist: Object.entries(product.prices).map(
    ([id, { value, discounted }]) => ({
      pricelist: { id: Number(id) },
      priceByMarket: [
        {
          markets: [1],
          price: money(discounted ?? value),
          originalPrice: money(value),
        },
        { markets: [2, 3], price: money(value), originalPrice: money(value) },
      ],
    }),
  ),
  bundle: product.bundle && {
    // Centra also gives the bundle an ID of its own, which isn't the product's.
    id: product.id + 9000,
    type: product.bundle.type.toUpperCase(),
    sections: product.bundle.sections.map(({ id, quantity, products }) => ({
      id,
      quantity,
      items: products
        .flatMap((id) => find(store.products, id) ?? [])
        .filter(
          (item) => item.state !== 'inactive' && isSoldIn(item, scope.market),
        )
        .map((item) => toDisplayItem(store, item, scope)),
    })),
  },
})

const FILTERS: Record<string, 'brand' | 'collection' | 'category'> = {
  brands: 'brand',
  collections: 'collection',
  categories: 'category',
}

/** The filters that can be on in the settings of the store's API plugin. */
const EVERY_FILTER = Object.keys(FILTERS)

const root = (store: Store, offered: string[]) => ({
  languages: store.languages.map((code) => ({ code })),

  markets: ({ id }: { id?: number[] }) =>
    store.markets.filter((market) => !id || id.includes(market.id)),

  displayItems: ({
    where,
    sort,
    ...list
  }: ListArguments & { where: Where; sort: Sort[] }) => {
    // Centra ignores a filter that isn't on, without an error.
    const filters = (where.filters ?? []).filter(({ key }) =>
      offered.includes(key),
    )
    const found = store.products.filter(
      (product) =>
        product.state === 'active' &&
        isSoldIn(product, list.market) &&
        (!where.id || where.id.includes(product.id)) &&
        (!where.search ||
          product.name.toLowerCase().includes(where.search.toLowerCase())) &&
        filters.every(({ key, values }) => {
          const field = FILTERS[key]
          return field && values.includes(String(product[field]))
        }),
    )
    const sorted = isCompleteOrder(sort)
      ? sortProducts(found, sort)
      : [...found.slice(list.page), ...found.slice(0, list.page)]
    const result = page(sorted, list)
    const items = result.list.map((product) =>
      toDisplayItem(store, product, list),
    )
    // Only this list is null when it has no items.
    return {
      ...result,
      list: items.length > 0 ? items : null,
      // Every filter that is on, also when nothing matches. Its argument `keys`
      // doesn't make the list shorter.
      filters: offered.map((key) => ({
        key,
        anyAvailable: found.length > 0,
        selectedValues: filters.find((sent) => sent.key === key)?.values ?? [],
        values: [],
      })),
    }
  },

  categories: ({
    id,
    sort,
    ...list
  }: ListArguments & { id?: number[]; sort: string[] }) =>
    page(
      sortItems(
        store.categories.filter(
          (item) =>
            isSoldIn(item, list.market) && (!id || id.includes(item.id)),
        ),
        sort,
      ),
      list,
    ),

  brands: ({ sort, ...list }: ListArguments & { sort: string[] }) =>
    page(
      sortItems(
        // Issue #35 found that a real store gives those with a product in its lists.
        store.brands.filter(
          ({ id }) =>
            !list.market ||
            store.products.some(
              (product) =>
                product.brand === id &&
                product.state === 'active' &&
                isSoldIn(product, list.market),
            ),
        ),
        sort,
      ),
      list,
    ),

  collections: ({
    ids,
    sort,
    ...list
  }: ListArguments & { ids?: number[]; sort: string[] }) =>
    page(
      sortItems(
        store.collections.filter(
          (item) =>
            isSoldIn(item, list.market) && (!ids || ids.includes(item.id)),
        ),
        sort,
      ),
      list,
    ),
})

export const answerStorefront = async (
  request: Request,
  {
    mode = 'NO_SESSION',
    filters = EVERY_FILTER,
  }: { mode?: Mode; filters?: string[] } = {},
): Promise<Response> => {
  const { query, variables } = (await request.json()) as {
    query: string
    variables: Record<string, unknown>
  }
  const result = await graphql({
    schema,
    source: query,
    variableValues: variables,
    rootValue: root(store, filters),
    contextValue: mode,
  })
  return Response.json(result)
}
