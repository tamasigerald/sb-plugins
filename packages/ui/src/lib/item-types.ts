import type { Feature } from 'sb-centra-client'

/** What the option `types` accepts, in the order in which an editor is offered them. */
export const TYPES = ['product', 'category', 'brand', 'collection'] as const
export type ItemType = (typeof TYPES)[number]
export const isType = (value: unknown): value is ItemType =>
  TYPES.some((type) => type === value)

/** What the option `save` can keep next to each ID. */
export const COPIES = ['uri', 'name', 'productNumber'] as const
export type CopyName = (typeof COPIES)[number]
export type Copies = { [name in CopyName]?: string }

type TypeFacts = {
  one: string
  many: string
  /** Its path in the proxy. */
  route: string
  /** What the connection needs for it. Every one has products and categories. */
  feature?: Feature
  copies: readonly CopyName[]
  /** Only products have a picture and a price. */
  hasPicture: boolean
}

export const FACTS: Record<ItemType, TypeFacts> = {
  product: {
    one: 'product',
    many: 'products',
    route: 'products',
    copies: COPIES,
    hasPicture: true,
  },
  category: {
    one: 'category',
    many: 'categories',
    route: 'categories',
    copies: ['uri', 'name'],
    hasPicture: false,
  },
  brand: {
    one: 'brand',
    many: 'brands',
    route: 'brands',
    feature: 'brands',
    copies: ['uri', 'name'],
    hasPicture: false,
  },
  collection: {
    one: 'collection',
    many: 'collections',
    route: 'collections',
    feature: 'collections',
    copies: ['uri', 'name'],
    hasPicture: false,
  },
}

/** "3 products", or "3 items" before one of several types is chosen. */
export const countText = (count: number, type: ItemType | undefined) => {
  const { one, many } = type ? FACTS[type] : { one: 'item', many: 'items' }
  return `${count} ${count === 1 ? one : many}`
}

/** "products, brands or collections" */
export const manyOf = (types: ItemType[]) =>
  new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(
    types.map((type) => FACTS[type].many),
  )

/** When the proxy doesn’t have them, so only a developer can help. */
export const unsupportedText = (many: string) =>
  `The proxy has no ${many}. Ask your developer.`

/** When there is nothing else to pick. */
export const nothingText = (types: ItemType[]) => unsupportedText(manyOf(types))

/** When what is picked can’t be read, and the field offers other types. */
export const otherTypeText = (type: ItemType) =>
  `This API has no ${FACTS[type].many}. Pick something else.`
