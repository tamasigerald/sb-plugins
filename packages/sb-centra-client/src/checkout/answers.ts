// What the Checkout API answers, with only the fields that are read, and how it
// becomes what a catalogue returns. Centra gives the IDs as text, or as numbers
// inside some lists. A field that a store lacks is empty or isn't there.
import type {
  Brand,
  BundleType,
  Category,
  Collection,
  Market,
  Price,
  Product,
  ProductDetails,
} from '../catalogue.ts'
import { CatalogueError } from '../error.ts'

type Id = string | number | null

export type CentraProduct = {
  product: Id
  name?: string
  variantName?: string
  sku?: string
  uri?: string
  brand?: Id
  brandName?: string
  brandUri?: string
  collection?: Id
  collectionName?: string
  collectionUri?: string
  category?: Id
  categoryName?: string[]
  categoryUri?: string
  /** Only with the market "all". Read it with `toIds`. */
  markets?: unknown
  /** One list of URLs for each image size of the store. */
  media?: Record<string, string[]>
  /** Read it with `readAlt`. */
  mediaObjects?: unknown
  /** By the ID of each price list. */
  prices?: Record<string, CentraPrice | undefined>
  bundleInfo?: BundleInfo
}

type CentraPrice = {
  price?: string | null
  priceAsNumber?: number | null
  priceBeforeDiscount?: string | null
  priceBeforeDiscountAsNumber?: number | null
}

type BundleInfo = {
  type?: BundleType
  priceType?: 'static' | 'dynamic'
  /** Only in the answer of one bundle. */
  sections?: CentraSection[]
}

export type CentraSection = {
  section: Id
  quantity: number
  /** Read it with `toIds`. */
  products?: unknown
}

export type CentraCategory = { category: Id; name?: string[]; uri?: string }
export type CentraBrand = { brand: Id; name?: string; uri?: string }
export type CentraCollection = { collection: Id; name?: string; uri?: string }
export type CentraMarket = { market: Id; name?: string }
export type CentraLanguage = { language?: string }
export type CentraPriceList = {
  pricelist: Id
  currency?: { currency?: string }
}
export type CentraFilter = { field: string }

/** `undefined` when there is none, which Centra can also write as an empty text or a 0. */
export const readId = (id?: Id): number | undefined => {
  const number = Number(id)
  return Number.isInteger(number) && number > 0 ? number : undefined
}

export const toId = (id?: Id): number => {
  const number = readId(id)
  if (number) return number
  throw new CatalogueError('unexpected', 'Centra returned an item without ID')
}

const noList = () =>
  new CatalogueError('unexpected', "Centra didn't return the list")

/**
 * Centra can write a list as an object with a key for each item, and its
 * specification also has one inside another. What isn't a list is never read as
 * an empty one, because its items would seem missing.
 */
const toValues = (value: unknown): unknown[] => {
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).flat()
  }
  throw noList()
}

export const toList = <Item extends object>(value: unknown): Item[] => {
  const list = toValues(value)
  if (list.every((item) => typeof item === 'object' && item !== null)) {
    return list as Item[]
  }
  throw noList()
}

/**
 * For a list whose order matters. JavaScript sorts the keys of an object that
 * are numbers, so the order of one by ID is lost, and nothing would say it.
 */
export const inOrder = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value
  throw noList()
}

/** `undefined` in the place of what isn't an ID. */
export const toIds = (value: unknown) =>
  toValues(value).map((id) => readId(id as Id))

export const toCategory = ({
  category,
  name,
  uri,
}: CentraCategory): Category => ({
  id: toId(category),
  name: name ?? [],
  uri: uri ?? '',
})

export const toBrand = ({ brand, name, uri }: CentraBrand): Brand => ({
  id: toId(brand),
  name: name ?? '',
  uri: uri ?? '',
})

export const toCollection = ({
  collection,
  name,
  uri,
}: CentraCollection): Collection => ({
  id: toId(collection),
  name: name ?? '',
  uri: uri ?? '',
})

export const toMarket = ({ market, name }: CentraMarket): Market => ({
  id: toId(market),
  name: name ?? '',
})

/**
 * Centra's specification has one object here, though a product can have several
 * pictures, so a list is read too. Another shape only loses the text, because the
 * product is right without it.
 */
const readAlt = (mediaObjects: unknown) => {
  const first: unknown = [mediaObjects].flat()[0]
  const text = (first as { altText?: unknown } | null | undefined)?.altText
  return typeof text === 'string' && text ? text : null
}

const toPicture = ({ media, mediaObjects }: CentraProduct) => {
  // The size that the Storefront API gives when none is asked for.
  const url = (media?.standard ?? Object.values(media ?? {})[0])?.[0]
  return url ? { url, alt: readAlt(mediaObjects) } : null
}

const toPrice = (
  { prices, bundleInfo }: CentraProduct,
  { id, currency }: PriceList,
): Price | null => {
  // It depends on what the shopper chooses.
  if (bundleInfo?.type === 'flexible' && bundleInfo.priceType === 'dynamic') {
    return null
  }
  const price = prices?.[id]
  const value = price?.priceBeforeDiscountAsNumber ?? price?.priceAsNumber
  const formatted = price?.priceBeforeDiscount ?? price?.price
  return typeof value === 'number' && formatted && currency
    ? { value, currency, formatted }
    : null
}

/** `currency` is missing when the store doesn't have the price list. */
export type PriceList = { id: number; currency?: string }

/** What a product needs that isn't in its own answer. */
export type Surroundings = {
  details: ProductDetails
  /** The markets that the catalogue may read. */
  markets: Market[]
  priceList?: PriceList
}

/** The brand, the collection or the category of a product, when it has one. */
const toPart = <Part extends { id: number }>(
  id: Id | undefined,
  part: Omit<Part, 'id'>,
) => {
  const number = readId(id)
  return number ? { id: number, ...part } : null
}

export const toProduct = (
  item: CentraProduct,
  { details, markets, priceList }: Surroundings,
): Product => {
  const soldIn = item.markets ? toIds(item.markets) : undefined
  return {
    id: toId(item.product),
    name: item.name ?? '',
    variant: item.variantName || null,
    productNumber: item.sku ?? '',
    uri: item.uri ?? '',
    picture: toPicture(item),
    ...(soldIn && {
      hiddenInMarkets: markets.filter(({ id }) => !soldIn.includes(id)),
    }),
    bundleType: item.bundleInfo?.type ?? null,
    ...(details.brand && {
      brand: toPart<Brand>(item.brand, {
        name: item.brandName ?? '',
        uri: item.brandUri ?? '',
      }),
    }),
    ...(details.collection && {
      collection: toPart<Collection>(item.collection, {
        name: item.collectionName ?? '',
        uri: item.collectionUri ?? '',
      }),
    }),
    ...(details.category && {
      category: toPart<Category>(item.category, {
        name: item.categoryName ?? [],
        uri: item.categoryUri ?? '',
      }),
    }),
    ...(details.attributes && { attributes: [] }),
    ...(priceList && { price: toPrice(item, priceList) }),
  }
}
