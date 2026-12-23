/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type BrandSort =
  | 'id_ASC'
  | 'id_DESC'
  | 'name_ASC'
  | 'name_DESC';

export type BundleType =
  | 'FIXED'
  | 'FLEXIBLE';

export type CategorySort =
  | 'customOrder_ASC'
  | 'id_ASC'
  | 'id_DESC'
  | 'name_ASC'
  | 'name_DESC';

export type CollectionSort =
  | 'id_ASC'
  | 'id_DESC'
  | 'name_ASC'
  | 'name_DESC';

export type CustomSortInput = {
  key: SortKey;
  order: SortOrder;
};

export type DisplayItemFilter = {
  filters?: Array<FilterInput> | null | undefined;
  id?: Array<number> | null | undefined;
  onlyAvailable?: boolean;
  onlyPrimaryVariant?: boolean;
  search?: string | null | undefined;
  searchInFields?: Array<SearchField>;
};

export type FilterInput = {
  key: string;
  values: Array<string>;
};

export type SearchField =
  | 'BRAND_NAME'
  | 'CATEGORY_NAME'
  | 'COLLECTION_NAME'
  | 'DESCRIPTION'
  | 'FUZZY_NAME'
  | 'FUZZY_PRODUCT_VARIANT_NAME'
  | 'GTIN'
  | 'NAME'
  | 'PRODUCT_NUMBER'
  | 'PRODUCT_VARIANT_NAME'
  | 'SHORT_DESCRIPTION'
  | 'SIZE_NUMBER';

export type SortKey =
  | 'CATEGORY'
  | 'COLLECTION'
  | 'CREATED_AT'
  | 'MODIFIED_AT'
  | 'PRICE'
  | 'PRODUCT_NUMBER'
  | 'PRODUCT_VARIANT_NUMBER'
  | 'SKU'
  | 'URI';

export type SortOrder =
  | 'ASC'
  | 'DESC';

export type ProductFragment = { id: number, name: string, uri: string, productNumber: string, productVariant: { name: string | null }, media: Array<{ altText: string | null, source: { url: string } }>, markets: Array<{ id: number }>, bundle: { type: BundleType } | null, brand?: { id: number, name: string, uri: string } | null, collection?: { id: number, name: string, uri: string } | null, category?: { id: number, name: Array<string> | null, uri: string } | null, attributes?: Array<{ type: { name: string }, elements: Array<
      | { key: string, choice: { name: string } }
      | { url: string | null, key: string }
      | { key: string, text: string }
    > }>, priceByPricelist?: Array<{ pricelist: { id: number }, priceByMarket: Array<{ originalPrice: { value: number, formatted: string, currency: { code: string } } }> }> };

export type CategoryFragment = { id: number, name: Array<string> | null, uri: string };

export type BrandFragment = { id: number, name: string, uri: string };

export type CollectionFragment = { id: number, name: string, uri: string };

export type PaginationFragment = { currentPage: number, lastPage: number, hasNextPage: boolean, total: number };

export type NoSessionFragment = { markets: Array<{ id: number }> };

export type SettingsQueryVariables = Exact<{
  market?: Array<number> | number | null | undefined;
}>;


export type SettingsQuery = { languages: Array<{ code: string }>, markets: Array<{ id: number }> };

export type ProductsQueryVariables = Exact<{
  where: DisplayItemFilter;
  sort: Array<CustomSortInput> | CustomSortInput;
  page: number;
  limit: number;
  market?: Array<number> | number | null | undefined;
  languageCode?: Array<string> | string | null | undefined;
  withBrand: boolean;
  withCollection: boolean;
  withCategory: boolean;
  withAttributes: boolean;
  attributes: Array<string> | string;
  withPrice: boolean;
  withFilters: boolean;
}>;


export type ProductsQuery = { displayItems: { filters?: Array<{ key: string, selectedValues: Array<string> }> | null, list: Array<{ id: number, name: string, uri: string, productNumber: string, productVariant: { name: string | null }, media: Array<{ altText: string | null, source: { url: string } }>, markets: Array<{ id: number }>, bundle: { type: BundleType } | null, brand?: { id: number, name: string, uri: string } | null, collection?: { id: number, name: string, uri: string } | null, category?: { id: number, name: Array<string> | null, uri: string } | null, attributes?: Array<{ type: { name: string }, elements: Array<
          | { key: string, choice: { name: string } }
          | { url: string | null, key: string }
          | { key: string, text: string }
        > }>, priceByPricelist?: Array<{ pricelist: { id: number }, priceByMarket: Array<{ originalPrice: { value: number, formatted: string, currency: { code: string } } }> }> }> | null, pagination: { currentPage: number, lastPage: number, hasNextPage: boolean, total: number }, userErrors: Array<{ message: string }> }, markets: Array<{ id: number, name: string }> };

export type BundleQueryVariables = Exact<{
  where: DisplayItemFilter;
  sort: Array<CustomSortInput> | CustomSortInput;
  market?: Array<number> | number | null | undefined;
  languageCode?: Array<string> | string | null | undefined;
  withBrand: boolean;
  withCollection: boolean;
  withCategory: boolean;
  withAttributes: boolean;
  attributes: Array<string> | string;
  withPrice: boolean;
}>;


export type BundleQuery = { displayItems: { list: Array<{ id: number, name: string, uri: string, productNumber: string, bundle: { type: BundleType, sections: Array<{ id: number, quantity: number, items: Array<{ id: number, name: string, uri: string, productNumber: string, productVariant: { name: string | null }, media: Array<{ altText: string | null, source: { url: string } }>, markets: Array<{ id: number }>, bundle: { type: BundleType } | null, brand?: { id: number, name: string, uri: string } | null, collection?: { id: number, name: string, uri: string } | null, category?: { id: number, name: Array<string> | null, uri: string } | null, attributes?: Array<{ type: { name: string }, elements: Array<
                | { key: string, choice: { name: string } }
                | { url: string | null, key: string }
                | { key: string, text: string }
              > }>, priceByPricelist?: Array<{ pricelist: { id: number }, priceByMarket: Array<{ originalPrice: { value: number, formatted: string, currency: { code: string } } }> }> }> }> } | null, productVariant: { name: string | null }, media: Array<{ altText: string | null, source: { url: string } }>, markets: Array<{ id: number }>, brand?: { id: number, name: string, uri: string } | null, collection?: { id: number, name: string, uri: string } | null, category?: { id: number, name: Array<string> | null, uri: string } | null, attributes?: Array<{ type: { name: string }, elements: Array<
          | { key: string, choice: { name: string } }
          | { url: string | null, key: string }
          | { key: string, text: string }
        > }>, priceByPricelist?: Array<{ pricelist: { id: number }, priceByMarket: Array<{ originalPrice: { value: number, formatted: string, currency: { code: string } } }> }> }> | null, pagination: { currentPage: number, lastPage: number, hasNextPage: boolean, total: number }, userErrors: Array<{ message: string }> }, markets: Array<{ id: number, name: string }> };

export type CategoriesQueryVariables = Exact<{
  id?: Array<number> | number | null | undefined;
  sort: Array<CategorySort> | CategorySort;
  page: number;
  limit: number;
  market?: Array<number> | number | null | undefined;
  languageCode?: Array<string> | string | null | undefined;
}>;


export type CategoriesQuery = { categories: { list: Array<{ id: number, name: Array<string> | null, uri: string }>, pagination: { currentPage: number, lastPage: number, hasNextPage: boolean, total: number }, userErrors: Array<{ message: string }> } | null, markets: Array<{ id: number }> };

export type BrandsQueryVariables = Exact<{
  sort: Array<BrandSort> | BrandSort;
  page: number;
  limit: number;
  market?: Array<number> | number | null | undefined;
}>;


export type BrandsQuery = { brands: { list: Array<{ id: number, name: string, uri: string }>, pagination: { currentPage: number, lastPage: number, hasNextPage: boolean, total: number }, userErrors: Array<{ message: string }> } | null, markets: Array<{ id: number }> };

export type CollectionsQueryVariables = Exact<{
  ids?: Array<number> | number | null | undefined;
  sort: Array<CollectionSort> | CollectionSort;
  page: number;
  limit: number;
  market?: Array<number> | number | null | undefined;
}>;


export type CollectionsQuery = { collections: { list: Array<{ id: number, name: string, uri: string }>, pagination: { currentPage: number, lastPage: number, hasNextPage: boolean, total: number }, userErrors: Array<{ message: string }> } | null, markets: Array<{ id: number }> };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const BrandFragmentDoc = new TypedDocumentString(`
    fragment Brand on Brand {
  id
  name
  uri
}
    `, {"fragmentName":"Brand"}) as unknown as TypedDocumentString<BrandFragment, unknown>;
export const CollectionFragmentDoc = new TypedDocumentString(`
    fragment Collection on Collection {
  id
  name
  uri
}
    `, {"fragmentName":"Collection"}) as unknown as TypedDocumentString<CollectionFragment, unknown>;
export const CategoryFragmentDoc = new TypedDocumentString(`
    fragment Category on Category {
  id
  name
  uri
}
    `, {"fragmentName":"Category"}) as unknown as TypedDocumentString<CategoryFragment, unknown>;
export const ProductFragmentDoc = new TypedDocumentString(`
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
    fragment Category on Category {
  id
  name
  uri
}
fragment Brand on Brand {
  id
  name
  uri
}
fragment Collection on Collection {
  id
  name
  uri
}`, {"fragmentName":"Product"}) as unknown as TypedDocumentString<ProductFragment, unknown>;
export const PaginationFragmentDoc = new TypedDocumentString(`
    fragment Pagination on PaginationInfo {
  currentPage
  lastPage
  hasNextPage
  total
}
    `, {"fragmentName":"Pagination"}) as unknown as TypedDocumentString<PaginationFragment, unknown>;
export const NoSessionFragmentDoc = new TypedDocumentString(`
    fragment NoSession on Query {
  markets(id: $market) {
    id
  }
}
    `, {"fragmentName":"NoSession"}) as unknown as TypedDocumentString<NoSessionFragment, unknown>;
export const SettingsDocument = new TypedDocumentString(`
    query Settings($market: [Int!]) {
  languages {
    code
  }
  ...NoSession
}
    fragment NoSession on Query {
  markets(id: $market) {
    id
  }
}`) as unknown as TypedDocumentString<SettingsQuery, SettingsQueryVariables>;
export const ProductsDocument = new TypedDocumentString(`
    query Products($where: DisplayItemFilter!, $sort: [CustomSortInput!]!, $page: Int!, $limit: Int!, $market: [Int!], $languageCode: [String!], $withBrand: Boolean!, $withCollection: Boolean!, $withCategory: Boolean!, $withAttributes: Boolean!, $attributes: [String!]!, $withPrice: Boolean!, $withFilters: Boolean!) {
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
fragment Category on Category {
  id
  name
  uri
}
fragment Brand on Brand {
  id
  name
  uri
}
fragment Collection on Collection {
  id
  name
  uri
}
fragment Pagination on PaginationInfo {
  currentPage
  lastPage
  hasNextPage
  total
}`) as unknown as TypedDocumentString<ProductsQuery, ProductsQueryVariables>;
export const BundleDocument = new TypedDocumentString(`
    query Bundle($where: DisplayItemFilter!, $sort: [CustomSortInput!]!, $market: [Int!], $languageCode: [String!], $withBrand: Boolean!, $withCollection: Boolean!, $withCategory: Boolean!, $withAttributes: Boolean!, $attributes: [String!]!, $withPrice: Boolean!) {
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
fragment Category on Category {
  id
  name
  uri
}
fragment Brand on Brand {
  id
  name
  uri
}
fragment Collection on Collection {
  id
  name
  uri
}
fragment Pagination on PaginationInfo {
  currentPage
  lastPage
  hasNextPage
  total
}`) as unknown as TypedDocumentString<BundleQuery, BundleQueryVariables>;
export const CategoriesDocument = new TypedDocumentString(`
    query Categories($id: [Int!], $sort: [CategorySort!]!, $page: Int!, $limit: Int!, $market: [Int!], $languageCode: [String!]) {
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
    fragment Category on Category {
  id
  name
  uri
}
fragment Pagination on PaginationInfo {
  currentPage
  lastPage
  hasNextPage
  total
}
fragment NoSession on Query {
  markets(id: $market) {
    id
  }
}`) as unknown as TypedDocumentString<CategoriesQuery, CategoriesQueryVariables>;
export const BrandsDocument = new TypedDocumentString(`
    query Brands($sort: [BrandSort!]!, $page: Int!, $limit: Int!, $market: [Int!]) {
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
    fragment Brand on Brand {
  id
  name
  uri
}
fragment Pagination on PaginationInfo {
  currentPage
  lastPage
  hasNextPage
  total
}
fragment NoSession on Query {
  markets(id: $market) {
    id
  }
}`) as unknown as TypedDocumentString<BrandsQuery, BrandsQueryVariables>;
export const CollectionsDocument = new TypedDocumentString(`
    query Collections($ids: [Int!], $sort: [CollectionSort!]!, $page: Int!, $limit: Int!, $market: [Int!]) {
  collections(ids: $ids, sort: $sort, page: $page, limit: $limit, market: $market) {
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
    fragment Collection on Collection {
  id
  name
  uri
}
fragment Pagination on PaginationInfo {
  currentPage
  lastPage
  hasNextPage
  total
}
fragment NoSession on Query {
  markets(id: $market) {
    id
  }
}`) as unknown as TypedDocumentString<CollectionsQuery, CollectionsQueryVariables>;