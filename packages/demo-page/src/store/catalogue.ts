// The invented store: what a store's client answers, and what its cards show.
import {
  demoBrands,
  demoBundles,
  demoCategories,
  demoCollections,
  demoProducts,
  searchProducts,
} from 'ui/demo/catalogue'
import type { Type } from '../../../../plugins/centra-picker/store/picked-items.ts'

const LISTS: Record<string, { id: number }[]> = {
  displayItems: demoProducts,
  categories: demoCategories,
  collections: demoCollections,
  brands: demoBrands,
}

/** The place of the client that the examples ask a store for. */
export const request = async <Item>(query: string, variables: object) => {
  const name = Object.keys(LISTS).find((one) => query.includes(`${one}(`)) ?? ''
  const { ids }: { ids?: number[] } = Object(variables)
  const list = LISTS[name]?.filter(({ id }) => !ids || ids.includes(id)) ?? []
  // The query says which fields each one has, and these have all of them.
  const answer = { list: list as unknown as Item[] }
  return { items: answer, displayItems: answer }
}

const FILTERS = {
  category: 'categories',
  brand: 'brands',
  collection: 'collections',
}

/** The product itself, or the ones of a category, a brand or a collection. */
const productsOf = (type: Type, id: number) =>
  type === 'product'
    ? demoProducts.filter((one) => one.id === id)
    : searchProducts(
        demoProducts,
        new URLSearchParams({ [FILTERS[type]]: `${id}` }),
      )

/** The first product of each section, as the page of the bundle starts. */
const priceOfBundle = (id: number) =>
  demoBundles
    .find((one) => one.id === id)
    ?.sections.reduce(
      (sum, { products: [first] }) => sum + (first?.price?.value ?? 0),
      0,
    )

export type Card = {
  id: number
  name: string
  uri: string
  picture?: string
  /** Only a product has them. */
  variant?: string | null
  price?: number
}

type Item = { id: number; name: string | string[] | null; uri: string }

/** What the examples give, with the picture and the price that a shopper sees. */
export const cardOf = (type: Type, { id, name, uri }: Item): Card => {
  const products = productsOf(type, id)
  const product = type === 'product' ? products[0] : undefined
  return {
    id,
    // A category has the names of the ones that it is in before its own.
    name: [name].flat().at(-1) ?? '',
    uri,
    picture: products.find(({ picture }) => picture)?.picture?.url,
    variant: product?.variant,
    price: product && (product.price?.value ?? priceOfBundle(id)),
  }
}

const EUROS = new Intl.NumberFormat('en', {
  style: 'currency',
  currency: 'EUR',
})
export const euros = (value: number) => EUROS.format(value)
