// Centra's Storefront API, answering from the invented store. It runs each query
// against Centra's own schema, so a wrong field or argument fails here too, and
// it repeats what issue #16 found on a real store.
import { readFileSync } from 'node:fs'
import {
  buildSchema,
  defaultFieldResolver,
  GraphQLSchema,
  graphql,
  isObjectType,
} from 'graphql'
import {
  type Store,
  type StoreAttribute,
  type StoreProduct,
  store,
} from './store.ts'

const published = buildSchema(
  readFileSync(
    new URL('../schema/storefront.graphql', import.meta.url),
    'utf8',
  ),
).toConfig()
const schema = new GraphQLSchema({
  ...published,
  // `graphql` refuses to run a schema that has it, and no query here uses it.
  directives: published.directives.filter(({ name }) => name !== 'defer'),
})

/** The mode of the token. In a session, the lists aren't filtered by its market as Centra does. */
type Mode = 'NO_SESSION' | 'SESSION'

// The schema says which fields need a mode only in their descriptions.
for (const type of published.types.filter(isObjectType)) {
  for (const field of Object.values(type.getFields())) {
    const needed = field.description?.match(
      /Required \[operating mode]\(#operating-mode\): `(\w+)`/,
    )?.[1]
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
  // Centra answers with another page when the one asked for doesn't exist.
  const currentPage = Math.min(page, lastPage)
  return {
    list: items.slice((currentPage - 1) * size, currentPage * size),
    pagination: {
      currentPage,
      lastPage,
      hasNextPage: currentPage < lastPage,
      hasPreviousPage: currentPage > 1,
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
  formattedValue: `${value.toFixed(2)} EUR`,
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
  name: product.translations[scope.languageCode?.[0] ?? ''] ?? product.name,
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

const root = (store: Store) => ({
  markets: ({ id }: { id?: number[] }) =>
    store.markets.filter((market) => !id || id.includes(market.id)),

  displayItems: ({
    where,
    sort,
    ...list
  }: ListArguments & { where: Where; sort: Sort[] }) => {
    const found = store.products.filter(
      (product) =>
        product.state === 'active' &&
        isSoldIn(product, list.market) &&
        (!where.id || where.id.includes(product.id)) &&
        (!where.search ||
          product.name.toLowerCase().includes(where.search.toLowerCase())) &&
        (where.filters ?? []).every(({ key, values }) => {
          const field = FILTERS[key]
          if (!field) throw new Error(`Centra has no filter "${key}"`)
          return values.includes(String(product[field]))
        }),
    )
    const sorted = isCompleteOrder(sort)
      ? sortProducts(found, sort)
      : [...found.slice(list.page), ...found.slice(0, list.page)]
    const result = page(sorted, list)
    return {
      ...result,
      list: result.list.map((product) => toDisplayItem(store, product, list)),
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
        store.brands.filter((item) => isSoldIn(item, list.market)),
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
  mode: Mode = 'NO_SESSION',
): Promise<Response> => {
  const { query, variables } = (await request.json()) as {
    query: string
    variables: Record<string, unknown>
  }
  const result = await graphql({
    schema,
    source: query,
    variableValues: variables,
    rootValue: root(store),
    contextValue: mode,
  })
  return Response.json(result)
}
