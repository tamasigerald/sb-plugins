export type * from './catalogue.ts'
export { CatalogueError, type CatalogueErrorCode } from './error.ts'
export {
  createStorefrontCatalogue,
  type StorefrontOptions,
} from './storefront/adapter.ts'
