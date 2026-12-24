// What the options `show` and `pricelist` add to each product.
import type { Attribute, Product } from 'sb-centra-client'
import { type CentraOptions, DETAILS } from './centra-options'

/** What the proxy is asked for of each product, besides what it always gives. */
export const detailsQuery = ({
  show,
  priceList,
}: Pick<CentraOptions, 'show' | 'priceList'>) => {
  const query = new URLSearchParams()
  const details = show.filter((name) => DETAILS.includes(name))
  const attributes = show.filter((name) => !DETAILS.includes(name))
  if (details.length > 0) query.set('include', details.join())
  if (attributes.length > 0) query.set('attributes', attributes.join())
  if (priceList) query.set('priceList', String(priceList))
  return query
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
    // The first space doesn't break, so that no line starts with the dot.
    .join('\u00a0· ')
