/* eslint-disable */
import * as types from './graphql.ts';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  fragment Product on DisplayItem {\n    id\n    name\n    uri\n    productNumber\n    productVariant {\n      name\n    }\n    media {\n      altText\n      source {\n        url\n      }\n    }\n    markets {\n      id\n    }\n    bundle {\n      type\n    }\n    brand @include(if: $withBrand) {\n      ...Brand\n    }\n    collection @include(if: $withCollection) {\n      ...Collection\n    }\n    category @include(if: $withCategory) {\n      ...Category\n    }\n    attributes(keys: $attributes) @include(if: $withAttributes) {\n      type {\n        name\n      }\n      elements {\n        key\n        ... on AttributeStringElement {\n          text: value\n        }\n        ... on AttributeChoiceElement {\n          choice: value {\n            name\n          }\n        }\n        ... on AttributeFileElement {\n          url\n        }\n        ... on AttributeImageElement {\n          url\n        }\n      }\n    }\n    priceByPricelist @include(if: $withPrice) {\n      pricelist {\n        id\n      }\n      priceByMarket {\n        originalPrice {\n          value\n          formatted\n          currency {\n            code\n          }\n        }\n      }\n    }\n  }\n": typeof types.ProductFragmentDoc,
    "\n  fragment Category on Category {\n    id\n    name\n    uri\n  }\n": typeof types.CategoryFragmentDoc,
    "\n  fragment Brand on Brand {\n    id\n    name\n    uri\n  }\n": typeof types.BrandFragmentDoc,
    "\n  fragment Collection on Collection {\n    id\n    name\n    uri\n  }\n": typeof types.CollectionFragmentDoc,
    "\n  fragment Pagination on PaginationInfo {\n    currentPage\n    lastPage\n    hasNextPage\n    total\n  }\n": typeof types.PaginationFragmentDoc,
    "\n  fragment NoSession on Query {\n    markets(id: $market) {\n      id\n    }\n  }\n": typeof types.NoSessionFragmentDoc,
    "\n  query Settings($market: [Int!]) {\n    languages {\n      code\n    }\n    ...NoSession\n  }\n": typeof types.SettingsDocument,
    "\n  query Products(\n    $where: DisplayItemFilter!\n    $sort: [CustomSortInput!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n    $languageCode: [String!]\n    $withBrand: Boolean!\n    $withCollection: Boolean!\n    $withCategory: Boolean!\n    $withAttributes: Boolean!\n    $attributes: [String!]!\n    $withPrice: Boolean!\n    $withFilters: Boolean!\n  ) {\n    displayItems(\n      where: $where\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n      languageCode: $languageCode\n    ) {\n      filters @include(if: $withFilters) {\n        key\n        selectedValues\n      }\n      list {\n        ...Product\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    markets(id: $market) {\n      id\n      name\n    }\n  }\n": typeof types.ProductsDocument,
    "\n  query Bundle(\n    $where: DisplayItemFilter!\n    $sort: [CustomSortInput!]!\n    $market: [Int!]\n    $languageCode: [String!]\n    $withBrand: Boolean!\n    $withCollection: Boolean!\n    $withCategory: Boolean!\n    $withAttributes: Boolean!\n    $attributes: [String!]!\n    $withPrice: Boolean!\n  ) {\n    displayItems(\n      where: $where\n      sort: $sort\n      limit: 1\n      market: $market\n      languageCode: $languageCode\n    ) {\n      list {\n        ...Product\n        bundle {\n          sections {\n            id\n            quantity\n            items {\n              ...Product\n            }\n          }\n        }\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    markets(id: $market) {\n      id\n      name\n    }\n  }\n": typeof types.BundleDocument,
    "\n  query Categories(\n    $id: [Int!]\n    $sort: [CategorySort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n    $languageCode: [String!]\n  ) {\n    categories(\n      id: $id\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n      languageCode: $languageCode\n    ) {\n      list {\n        ...Category\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n": typeof types.CategoriesDocument,
    "\n  query Brands(\n    $sort: [BrandSort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n  ) {\n    brands(sort: $sort, page: $page, limit: $limit, market: $market) {\n      list {\n        ...Brand\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n": typeof types.BrandsDocument,
    "\n  query Collections(\n    $ids: [Int!]\n    $sort: [CollectionSort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n  ) {\n    collections(\n      ids: $ids\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n    ) {\n      list {\n        ...Collection\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n": typeof types.CollectionsDocument,
};
const documents: Documents = {
    "\n  fragment Product on DisplayItem {\n    id\n    name\n    uri\n    productNumber\n    productVariant {\n      name\n    }\n    media {\n      altText\n      source {\n        url\n      }\n    }\n    markets {\n      id\n    }\n    bundle {\n      type\n    }\n    brand @include(if: $withBrand) {\n      ...Brand\n    }\n    collection @include(if: $withCollection) {\n      ...Collection\n    }\n    category @include(if: $withCategory) {\n      ...Category\n    }\n    attributes(keys: $attributes) @include(if: $withAttributes) {\n      type {\n        name\n      }\n      elements {\n        key\n        ... on AttributeStringElement {\n          text: value\n        }\n        ... on AttributeChoiceElement {\n          choice: value {\n            name\n          }\n        }\n        ... on AttributeFileElement {\n          url\n        }\n        ... on AttributeImageElement {\n          url\n        }\n      }\n    }\n    priceByPricelist @include(if: $withPrice) {\n      pricelist {\n        id\n      }\n      priceByMarket {\n        originalPrice {\n          value\n          formatted\n          currency {\n            code\n          }\n        }\n      }\n    }\n  }\n": types.ProductFragmentDoc,
    "\n  fragment Category on Category {\n    id\n    name\n    uri\n  }\n": types.CategoryFragmentDoc,
    "\n  fragment Brand on Brand {\n    id\n    name\n    uri\n  }\n": types.BrandFragmentDoc,
    "\n  fragment Collection on Collection {\n    id\n    name\n    uri\n  }\n": types.CollectionFragmentDoc,
    "\n  fragment Pagination on PaginationInfo {\n    currentPage\n    lastPage\n    hasNextPage\n    total\n  }\n": types.PaginationFragmentDoc,
    "\n  fragment NoSession on Query {\n    markets(id: $market) {\n      id\n    }\n  }\n": types.NoSessionFragmentDoc,
    "\n  query Settings($market: [Int!]) {\n    languages {\n      code\n    }\n    ...NoSession\n  }\n": types.SettingsDocument,
    "\n  query Products(\n    $where: DisplayItemFilter!\n    $sort: [CustomSortInput!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n    $languageCode: [String!]\n    $withBrand: Boolean!\n    $withCollection: Boolean!\n    $withCategory: Boolean!\n    $withAttributes: Boolean!\n    $attributes: [String!]!\n    $withPrice: Boolean!\n    $withFilters: Boolean!\n  ) {\n    displayItems(\n      where: $where\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n      languageCode: $languageCode\n    ) {\n      filters @include(if: $withFilters) {\n        key\n        selectedValues\n      }\n      list {\n        ...Product\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    markets(id: $market) {\n      id\n      name\n    }\n  }\n": types.ProductsDocument,
    "\n  query Bundle(\n    $where: DisplayItemFilter!\n    $sort: [CustomSortInput!]!\n    $market: [Int!]\n    $languageCode: [String!]\n    $withBrand: Boolean!\n    $withCollection: Boolean!\n    $withCategory: Boolean!\n    $withAttributes: Boolean!\n    $attributes: [String!]!\n    $withPrice: Boolean!\n  ) {\n    displayItems(\n      where: $where\n      sort: $sort\n      limit: 1\n      market: $market\n      languageCode: $languageCode\n    ) {\n      list {\n        ...Product\n        bundle {\n          sections {\n            id\n            quantity\n            items {\n              ...Product\n            }\n          }\n        }\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    markets(id: $market) {\n      id\n      name\n    }\n  }\n": types.BundleDocument,
    "\n  query Categories(\n    $id: [Int!]\n    $sort: [CategorySort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n    $languageCode: [String!]\n  ) {\n    categories(\n      id: $id\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n      languageCode: $languageCode\n    ) {\n      list {\n        ...Category\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n": types.CategoriesDocument,
    "\n  query Brands(\n    $sort: [BrandSort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n  ) {\n    brands(sort: $sort, page: $page, limit: $limit, market: $market) {\n      list {\n        ...Brand\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n": types.BrandsDocument,
    "\n  query Collections(\n    $ids: [Int!]\n    $sort: [CollectionSort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n  ) {\n    collections(\n      ids: $ids\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n    ) {\n      list {\n        ...Collection\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n": types.CollectionsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment Product on DisplayItem {\n    id\n    name\n    uri\n    productNumber\n    productVariant {\n      name\n    }\n    media {\n      altText\n      source {\n        url\n      }\n    }\n    markets {\n      id\n    }\n    bundle {\n      type\n    }\n    brand @include(if: $withBrand) {\n      ...Brand\n    }\n    collection @include(if: $withCollection) {\n      ...Collection\n    }\n    category @include(if: $withCategory) {\n      ...Category\n    }\n    attributes(keys: $attributes) @include(if: $withAttributes) {\n      type {\n        name\n      }\n      elements {\n        key\n        ... on AttributeStringElement {\n          text: value\n        }\n        ... on AttributeChoiceElement {\n          choice: value {\n            name\n          }\n        }\n        ... on AttributeFileElement {\n          url\n        }\n        ... on AttributeImageElement {\n          url\n        }\n      }\n    }\n    priceByPricelist @include(if: $withPrice) {\n      pricelist {\n        id\n      }\n      priceByMarket {\n        originalPrice {\n          value\n          formatted\n          currency {\n            code\n          }\n        }\n      }\n    }\n  }\n"): typeof import('./graphql.ts').ProductFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment Category on Category {\n    id\n    name\n    uri\n  }\n"): typeof import('./graphql.ts').CategoryFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment Brand on Brand {\n    id\n    name\n    uri\n  }\n"): typeof import('./graphql.ts').BrandFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment Collection on Collection {\n    id\n    name\n    uri\n  }\n"): typeof import('./graphql.ts').CollectionFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment Pagination on PaginationInfo {\n    currentPage\n    lastPage\n    hasNextPage\n    total\n  }\n"): typeof import('./graphql.ts').PaginationFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment NoSession on Query {\n    markets(id: $market) {\n      id\n    }\n  }\n"): typeof import('./graphql.ts').NoSessionFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Settings($market: [Int!]) {\n    languages {\n      code\n    }\n    ...NoSession\n  }\n"): typeof import('./graphql.ts').SettingsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Products(\n    $where: DisplayItemFilter!\n    $sort: [CustomSortInput!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n    $languageCode: [String!]\n    $withBrand: Boolean!\n    $withCollection: Boolean!\n    $withCategory: Boolean!\n    $withAttributes: Boolean!\n    $attributes: [String!]!\n    $withPrice: Boolean!\n    $withFilters: Boolean!\n  ) {\n    displayItems(\n      where: $where\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n      languageCode: $languageCode\n    ) {\n      filters @include(if: $withFilters) {\n        key\n        selectedValues\n      }\n      list {\n        ...Product\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    markets(id: $market) {\n      id\n      name\n    }\n  }\n"): typeof import('./graphql.ts').ProductsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Bundle(\n    $where: DisplayItemFilter!\n    $sort: [CustomSortInput!]!\n    $market: [Int!]\n    $languageCode: [String!]\n    $withBrand: Boolean!\n    $withCollection: Boolean!\n    $withCategory: Boolean!\n    $withAttributes: Boolean!\n    $attributes: [String!]!\n    $withPrice: Boolean!\n  ) {\n    displayItems(\n      where: $where\n      sort: $sort\n      limit: 1\n      market: $market\n      languageCode: $languageCode\n    ) {\n      list {\n        ...Product\n        bundle {\n          sections {\n            id\n            quantity\n            items {\n              ...Product\n            }\n          }\n        }\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    markets(id: $market) {\n      id\n      name\n    }\n  }\n"): typeof import('./graphql.ts').BundleDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Categories(\n    $id: [Int!]\n    $sort: [CategorySort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n    $languageCode: [String!]\n  ) {\n    categories(\n      id: $id\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n      languageCode: $languageCode\n    ) {\n      list {\n        ...Category\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n"): typeof import('./graphql.ts').CategoriesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Brands(\n    $sort: [BrandSort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n  ) {\n    brands(sort: $sort, page: $page, limit: $limit, market: $market) {\n      list {\n        ...Brand\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n"): typeof import('./graphql.ts').BrandsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Collections(\n    $ids: [Int!]\n    $sort: [CollectionSort!]!\n    $page: Int!\n    $limit: Int!\n    $market: [Int!]\n  ) {\n    collections(\n      ids: $ids\n      sort: $sort\n      page: $page\n      limit: $limit\n      market: $market\n    ) {\n      list {\n        ...Collection\n      }\n      pagination {\n        ...Pagination\n      }\n      userErrors {\n        message\n      }\n    }\n    ...NoSession\n  }\n"): typeof import('./graphql.ts').CollectionsDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
