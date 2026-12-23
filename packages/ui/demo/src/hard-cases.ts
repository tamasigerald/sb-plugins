import type { ComponentProps } from 'react'
import type { ProductRow } from '#components/product-row'
import type { NewVersion } from '#lib/new-version'
import { bundles } from './data'

export type HardProduct = { id: number } & Pick<
  ComponentProps<typeof ProductRow>,
  'name' | 'detail' | 'picture' | 'price' | 'mark' | 'notSoldIn'
>

const pictureAt = (index: number) =>
  bundles[index]?.sections[0]?.products[0]?.picture

/** What a store can really have, and a row has to survive. */
export const HARD_PRODUCTS: HardProduct[] = [
  {
    id: 9001,
    name: 'Hand-knotted wool and recycled cotton throw with fringed edges, extra large, made to order in the colours of your choice',
    detail: 'Oat with a border in charcoal and rust, TH-1000-XL-2026-AW',
    picture: pictureAt(2),
    price: '€12,459.00',
  },
  {
    id: 9002,
    name: 'Chair without a picture',
    detail: 'Clay, CH-1001',
    price: '€189.00',
    mark: 'new',
  },
  {
    id: 9003,
    name: 'Lamp whose picture can’t be loaded',
    detail: 'Ink, LA-1003',
    picture: 'data:image/png;base64,broken',
    price: '€119.00',
  },
  { id: 9004, name: 'Product 9004', mark: 'missing' },
  {
    id: 9005,
    name: 'Mug that five markets don’t sell',
    detail: 'Moss, MU-1002',
    picture: pictureAt(1),
    price: '€18.00',
    mark: 'new',
    notSoldIn: [
      'Norway',
      'Switzerland',
      'the United Kingdom',
      'Liechtenstein',
      'the Faroe Islands',
    ],
  },
  {
    id: 9006,
    name: 'Donaudampfschifffahrtsgesellschaftskapitänsmützenhalterung',
    detail: 'Messing_poliert_und_lackiert_ohne_Leerzeichen_TA-2001',
    picture: pictureAt(0),
    price: '€65.00',
  },
]

const everyProduct = [
  ...new Map(
    bundles
      .flatMap(({ sections }) => sections)
      .flatMap(({ products }) => products)
      .map((product) => [product.id, product]),
  ).values(),
]

/** The hard ones, and then enough to need the number instead of a drag. */
export const HUNDREDS: HardProduct[] = [
  ...HARD_PRODUCTS,
  ...Array.from({ length: 294 }, (_, index): HardProduct => {
    const product = everyProduct[index % everyProduct.length]
    return {
      id: index + 1,
      name: product?.name ?? '',
      detail: product && `${product.variant}, ${product.number}`,
      picture: product?.picture,
      price: product?.price,
    }
  }),
]

const versionOf = (version: string, mayNeedChanges: boolean): NewVersion => ({
  version,
  mayNeedChanges,
  link: `https://github.com/tamasigerald/sb-plugins/releases/tag/centra-bundles-v${version}`,
})

export const VERSIONS = {
  patch: versionOf('0.1.1', false),
  breaking: versionOf('0.2.0', true),
  long: versionOf('12.10.24', true),
}
