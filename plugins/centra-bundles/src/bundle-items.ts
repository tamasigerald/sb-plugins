import type { Bundle, Product, Section } from 'sb-centra-client'
import type { BundleOrder } from './saved-orders'

/** A product where the editor sees it. ADR 2 says why a missing one is there. */
export type Item = {
  id: number
  /** Missing in Centra without it. */
  product?: Product
  /** Centra added it after the editor last ordered the bundle. */
  isNew: boolean
}

/**
 * The products of a section: in the editor's order, with the new ones at the
 * end, or in Centra's order. An order that has no such section is older than
 * it, so all its products are new.
 */
export const itemsOf = (
  { id, products }: Section,
  order: BundleOrder | undefined,
): Item[] => {
  const byId = new Map(products.map((product) => [product.id, product]))
  const saved = new Set(order?.sections.find((one) => one.id === id)?.products)
  const added = [...byId.values()].filter((product) => !saved.has(product.id))
  return [
    ...[...saved].map((id) => ({ id, product: byId.get(id), isNew: false })),
    ...added.map((product) => ({
      id: product.id,
      product,
      isNew: order !== undefined,
    })),
  ]
}

export const nameOf = ({ id, product }: Item) =>
  product?.name ?? `Product ${id}`

/** Its name for a screen reader, with what tells it apart from another one. */
export const labelOf = ({ id, product }: Item) =>
  product
    ? `${product.name}, ${product.variant || product.productNumber}`
    : `Product ${id}`

/** "3 new" and "1 missing", without what there is none of. */
const changesIn = (items: Item[]) => {
  const added = items.filter(({ isNew }) => isNew).length
  const missing = items.filter(({ product }) => !product).length
  return [
    added > 0 && `${added} new`,
    missing > 0 && `${missing} missing`,
  ].filter((text) => text !== false)
}

/** "10 products, 3 new, 1 missing". */
export const summaryOf = (items: Item[]) =>
  [
    `${items.length} product${items.length === 1 ? '' : 's'}`,
    ...changesIn(items),
  ].join(', ')

/** The sum of its sections: "3 new, 1 missing", or nothing. */
export const changesOf = ({ sections }: Bundle, order: BundleOrder) =>
  changesIn(sections.flatMap((section) => itemsOf(section, order))).join(', ')
