/**
 * A store's Centra catalogue, read only. Each of Centra's APIs has an adapter
 * with this interface.
 *
 * Every method rejects with a `CatalogueError` when Centra fails, and with a
 * `RangeError` when it is given an ID, a page or a limit that can't exist.
 */
export type Catalogue = {
  /**
   * What this API can do. Hide the rest: what it can't return is missing or
   * empty. It doesn't say which filters are on in the store's API plugin.
   */
  readonly supports: Readonly<Record<Feature, boolean>>

  /**
   * Newest first. Rejects with the code `unsupported` when a filter isn't
   * applied, because the products would seem to match it.
   */
  products(query?: ProductQuery): Promise<Page<Product>>
  /** By name, like brands and collections. */
  categories(query?: PageQuery): Promise<Page<Category>>
  brands(query?: PageQuery): Promise<Page<Brand>>
  collections(query?: PageQuery): Promise<Page<Collection>>

  productsById(ids: number[], details?: ProductDetails): Promise<Found<Product>>
  categoriesById(ids: number[]): Promise<Found<Category>>
  brandsById(ids: number[]): Promise<Found<Brand>>
  collectionsById(ids: number[]): Promise<Found<Collection>>

  /**
   * The bundle with this product ID, or `null` when Centra doesn't return it or
   * it isn't a bundle. Its sections can have products that `products` and
   * `productsById` don't return, such as one in Preview.
   */
  bundle(id: number, details?: ProductDetails): Promise<Bundle | null>

  /**
   * The settings of this catalogue that the store doesn't have: its language, or
   * any of its markets. The rest is still read, with the names in Centra's
   * default language, and with nothing of that market.
   */
  unknownSettings(): Promise<StoreSetting[]>
}

/** A setting whose value has to be in the store. */
export type StoreSetting = 'markets' | 'language'

export type Feature =
  | 'bundles'
  | 'brands'
  | 'collections'
  | 'productMarkets'
  | 'attributes'
  | 'prices'

export type PageQuery = {
  /** From 1, which is the default. */
  page?: number
  /** Items in a page, 100 at most. 20 by default. */
  limit?: number
}

export type Page<Item> = {
  items: Item[]
  /** The page that was asked for. One after the last has no items, and isn't an error. */
  page: number
  lastPage: number
  /** Items in all the pages. */
  total: number
}

export type Found<Item> = {
  /** Each item once, in the order of the IDs that were asked for. */
  items: Item[]
  /** The IDs that Centra didn't return. */
  missing: number[]
}

export type ProductFilter = 'categories' | 'brands' | 'collections'

/** A product has to match every filter, with any of its IDs. An empty list filters nothing. */
export type ProductQuery = PageQuery &
  ProductDetails & { search?: string } & {
    [filter in ProductFilter]?: number[]
  }

/** What is read of each product only when it is asked for. */
export type ProductDetails = {
  brand?: boolean
  collection?: boolean
  category?: boolean
  /** The names of custom attributes. Centra returns those that its API settings expose. */
  attributes?: string[]
  /** The ID of the price list whose price is read. */
  priceList?: number
}

export type Product = {
  id: number
  name: string
  variant: string | null
  productNumber: string
  uri: string
  picture: { url: string; alt: string | null } | null
  /** The markets that it isn't in, so their shoppers can't see it. Missing when the API can't tell. */
  hiddenInMarkets?: Market[]
  /** `null` when it isn't a bundle. A fixed one has nothing to choose. */
  bundleType: BundleType | null

  // Only when they were asked for.
  brand?: Brand | null
  collection?: Collection | null
  category?: Category | null
  attributes?: Attribute[]
  /** `null` without a price in that list, as in a bundle whose price depends on what is chosen. */
  price?: Price | null
}

export type BundleType = 'fixed' | 'flexible'

export type Bundle = Product & {
  bundleType: BundleType
  /** In Centra's order, and so are their products. */
  sections: Section[]
}

export type Section = {
  id: number
  /** How many products a shopper chooses from it. */
  quantity: number
  products: Product[]
}

export type Category = {
  id: number
  /** Its path, one text for each level, such as "Women" and "Shoes". */
  name: string[]
  uri: string
}

export type Brand = { id: number; name: string; uri: string }

export type Collection = { id: number; name: string; uri: string }

export type Market = { id: number; name: string }

/** A product has one for each value, so several can have the same name. */
export type Attribute = {
  name: string
  /** The text that a person reads, or the URL of an image or a file. */
  elements: { key: string; value: string }[]
}

/** The price in one price list, before the discount of any campaign. */
export type Price = {
  value: number
  /** Such as "EUR". */
  currency: string
  /** As Centra writes it for people, such as "10.00 EUR" or "1 000 EUR". Calculate with `value`. */
  formatted: string
}
