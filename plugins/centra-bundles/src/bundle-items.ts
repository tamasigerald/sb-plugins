import type { Attribute, Product, Section } from 'sb-centra-client'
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
  // Each one once, whatever another program wrote in the story.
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

/** "10 products, 3 new, 1 missing", without what there is none of. */
export const summaryOf = (items: Item[]) => {
  const added = items.filter(({ isNew }) => isNew).length
  const missing = items.filter(({ product }) => !product).length
  return [
    `${items.length} product${items.length === 1 ? '' : 's'}`,
    added > 0 && `${added} new`,
    missing > 0 && `${missing} missing`,
  ]
    .filter(Boolean)
    .join(', ')
}

/** The address of an image or of a file says nothing to an editor. */
const isAddress = (text: string) => /^https?:\/\//.test(text)

const textOf = (name: string, attributes: Attribute[]) => {
  const values = attributes
    .filter((attribute) => attribute.name === name)
    .flatMap(({ elements }) => elements.map(({ value }) => value.trim()))
    .filter((value) => value && !isAddress(value))
  return values.length > 0 ? `${name}: ${values.join(', ')}` : undefined
}

/** What the option `show` adds, in the order in which it was written. */
const shownOf = (product: Product, show: string[]) =>
  show.map((name) => {
    if (name === 'brand') return product.brand?.name
    if (name === 'collection') return product.collection?.name
    if (name === 'category') return product.category?.name.join(' / ')
    return textOf(name, product.attributes ?? [])
  })

/** "Oat, CH-1000 · Living / Chairs · material: Oak" */
export const detailOf = (product: Product, show: string[]) =>
  [
    [product.variant, product.productNumber].filter(Boolean).join(', '),
    ...shownOf(product, show),
  ]
    .filter(Boolean)
    .join(' · ')
