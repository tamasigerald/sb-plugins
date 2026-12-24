import type { ComponentProps } from 'react'
import type { ProductRow } from '#components/product-row'
import { noticeOf } from '#lib/new-version'
import { bundles, detailOf } from './data'

export type HardProduct = { id: number } & Pick<
  ComponentProps<typeof ProductRow>,
  'name' | 'detail' | 'picture' | 'price' | 'mark' | 'notSoldIn' | 'hasPicture'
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

/** What only a field has: no picture, or no room for why an item is missing. */
export const FIELD_ROWS: HardProduct[] = [
  {
    id: 1,
    name: 'Clothing / Made to last / Organic cotton / T-shirts with a boxy fit',
    hasPicture: false,
  },
  { id: 2, name: 'Category 9012', mark: 'missing', hasPicture: false },
  { id: 3, name: 'Product 9004', mark: 'missing' },
  { id: 4, name: 'Old hat', detail: 'HA-1004', mark: 'missing' },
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
      detail: detailOf({ product }),
      picture: product?.picture,
      price: product?.price,
    }
  }),
]

/** What a space admin with v0.1.0 is told. */
const noticeOfNew = (latest: string) =>
  noticeOf('centra-bundles', '0.1.0', latest)

export const VERSIONS = {
  patch: noticeOfNew('0.1.1'),
  breaking: noticeOfNew('0.2.0'),
  long: noticeOfNew('12.10.24'),
}
