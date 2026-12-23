// The documents that are sent to the Storefront API. After a change, run
// `bun run generate`, which writes their types. If they read something new, it
// says how to get it from Centra's schema.
import { graphql } from './generated/gql.ts'

graphql(`
  fragment Product on DisplayItem {
    id
    name
    uri
    productNumber
    productVariant {
      name
    }
    media {
      altText
      source {
        url
      }
    }
    markets {
      id
    }
    bundle {
      type
    }
    brand @include(if: $withBrand) {
      ...Brand
    }
    collection @include(if: $withCollection) {
      ...Collection
    }
    category @include(if: $withCategory) {
      ...Category
    }
    attributes(keys: $attributes) @include(if: $withAttributes) {
      type {
        name
      }
      elements {
        key
        ... on AttributeStringElement {
          text: value
        }
        ... on AttributeChoiceElement {
          choice: value {
            name
          }
        }
        ... on AttributeFileElement {
          url
        }
        ... on AttributeImageElement {
          url
        }
      }
    }
    priceByPricelist @include(if: $withPrice) {
      pricelist {
        id
      }
      priceByMarket {
        originalPrice {
          value
          formatted
          currency {
            code
          }
        }
      }
    }
  }
`)

graphql(`
  fragment Category on Category {
    id
    name
    uri
  }
`)

graphql(`
  fragment Brand on Brand {
    id
    name
    uri
  }
`)

graphql(`
  fragment Collection on Collection {
    id
    name
    uri
  }
`)

graphql(`
  fragment Pagination on PaginationInfo {
    currentPage
    lastPage
    hasNextPage
    total
  }
`)

// With a token in session mode, Centra answers a list with only the items of the
// session's market, and no error. It refuses to read the markets with one, so a
// query that has nothing else for no-session mode reads them too.
graphql(`
  fragment NoSession on Query {
    markets(id: $market) {
      id
    }
  }
`)

export const SettingsQuery = graphql(`
  query Settings($market: [Int!]) {
    languages {
      code
    }
    ...NoSession
  }
`)

export const ProductsQuery = graphql(`
  query Products(
    $where: DisplayItemFilter!
    $sort: [CustomSortInput!]!
    $page: Int!
    $limit: Int!
    $market: [Int!]
    $languageCode: [String!]
    $withBrand: Boolean!
    $withCollection: Boolean!
    $withCategory: Boolean!
    $withAttributes: Boolean!
    $attributes: [String!]!
    $withPrice: Boolean!
    $withFilters: Boolean!
  ) {
    displayItems(
      where: $where
      sort: $sort
      page: $page
      limit: $limit
      market: $market
      languageCode: $languageCode
    ) {
      filters @include(if: $withFilters) {
        key
        selectedValues
      }
      list {
        ...Product
      }
      pagination {
        ...Pagination
      }
      userErrors {
        message
      }
    }
    markets(id: $market) {
      id
      name
    }
  }
`)

export const BundleQuery = graphql(`
  query Bundle(
    $where: DisplayItemFilter!
    $sort: [CustomSortInput!]!
    $market: [Int!]
    $languageCode: [String!]
    $withBrand: Boolean!
    $withCollection: Boolean!
    $withCategory: Boolean!
    $withAttributes: Boolean!
    $attributes: [String!]!
    $withPrice: Boolean!
  ) {
    displayItems(
      where: $where
      sort: $sort
      limit: 1
      market: $market
      languageCode: $languageCode
    ) {
      list {
        ...Product
        bundle {
          sections {
            id
            quantity
            items {
              ...Product
            }
          }
        }
      }
      pagination {
        ...Pagination
      }
      userErrors {
        message
      }
    }
    markets(id: $market) {
      id
      name
    }
  }
`)

export const CategoriesQuery = graphql(`
  query Categories(
    $id: [Int!]
    $sort: [CategorySort!]!
    $page: Int!
    $limit: Int!
    $market: [Int!]
    $languageCode: [String!]
  ) {
    categories(
      id: $id
      sort: $sort
      page: $page
      limit: $limit
      market: $market
      languageCode: $languageCode
    ) {
      list {
        ...Category
      }
      pagination {
        ...Pagination
      }
      userErrors {
        message
      }
    }
    ...NoSession
  }
`)

export const BrandsQuery = graphql(`
  query Brands(
    $sort: [BrandSort!]!
    $page: Int!
    $limit: Int!
    $market: [Int!]
  ) {
    brands(sort: $sort, page: $page, limit: $limit, market: $market) {
      list {
        ...Brand
      }
      pagination {
        ...Pagination
      }
      userErrors {
        message
      }
    }
    ...NoSession
  }
`)

export const CollectionsQuery = graphql(`
  query Collections(
    $ids: [Int!]
    $sort: [CollectionSort!]!
    $page: Int!
    $limit: Int!
    $market: [Int!]
  ) {
    collections(
      ids: $ids
      sort: $sort
      page: $page
      limit: $limit
      market: $market
    ) {
      list {
        ...Collection
      }
      pagination {
        ...Pagination
      }
      userErrors {
        message
      }
    }
    ...NoSession
  }
`)
