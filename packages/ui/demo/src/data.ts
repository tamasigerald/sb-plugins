// Invented products. Nothing here comes from a real store.
import { pictureOf, type Shape } from './art'

export type Product = {
  id: number
  name: string
  variant: string
  number: string
  price: string
  picture?: string
  /** The markets where it isn't sold. */
  notIn?: string[]
}
export type Section = { id: number; name: string; products: Product[] }
export type Bundle = {
  id: number
  name: string
  category: string
  notIn?: string[]
  sections: Section[]
}

/** What a story saves: the products of each section of each bundle, as IDs. */
export type Orders = Record<number, Record<number, number[]>>

export type Item = {
  id: number
  product?: Product
  state: 'ok' | 'new' | 'missing'
}

const COLOURS = [
  ['Oat', '#d9cbb2'],
  ['Clay', '#b8694b'],
  ['Moss', '#6f7d55'],
  ['Ink', '#33405f'],
  ['Sand', '#c9a77c'],
  ['Chalk', '#eeece6'],
  ['Rust', '#96452e'],
  ['Sky', '#8fb0c9'],
  ['Plum', '#6d4459'],
  ['Charcoal', '#4b4c50'],
] as const

const LONG_NAME =
  'Hand-knotted wool and recycled cotton throw with fringed edges, extra large'

const LINES: Record<Shape, [name: string, price: number][]> = {
  chair: [
    ['Alder dining chair', 189],
    ['Fjell chair with armrests', 249],
    ['Holm stackable chair', 129],
  ],
  table: [
    ['Alder extendable table', 899],
    ['Holm round table', 649],
  ],
  lamp: [
    ['Kupol table lamp', 119],
    ['Lyra reading lamp', 89],
  ],
  mug: [['Tove stoneware mug', 18]],
  plate: [
    ['Tove dinner plate', 24],
    ['Tove side plate', 17],
  ],
  cushion: [['Linn cushion cover', 39]],
  throw: [[LONG_NAME, 159]],
  shirt: [
    ['Everyday T-shirt', 35],
    ['Heavy organic cotton T-shirt with a boxy fit', 49],
    ['Loose T-shirt', 39],
  ],
  trousers: [['Wide linen trousers', 95]],
  vase: [['Sten vase', 65]],
}

/** Every colour of every line of a shape. */
const productsOf = (shape: Shape, firstId: number): Product[] =>
  LINES[shape].flatMap(([name, price], line) =>
    COLOURS.map(([variant, colour], index) => ({
      id: firstId + line * COLOURS.length + index,
      name,
      variant,
      number: `${shape.slice(0, 2).toUpperCase()}-${10 + line}${index}0`,
      price: `€${price}.00`,
      picture: pictureOf(shape, colour),
    })),
  )

const POOL: Record<Shape, Product[]> = {
  chair: productsOf('chair', 4100),
  table: productsOf('table', 4200),
  lamp: productsOf('lamp', 4300),
  mug: productsOf('mug', 4400),
  plate: productsOf('plate', 4500),
  cushion: productsOf('cushion', 4600),
  throw: productsOf('throw', 4700),
  shirt: productsOf('shirt', 4800),
  trousers: productsOf('trousers', 4900),
  vase: productsOf('vase', 5000),
}

type Kit = {
  category: string
  sections: [name: string, shape: Shape, count: number][]
}

const DINING: Kit = {
  category: 'Living',
  sections: [
    ['Table', 'table', 5],
    ['Chairs', 'chair', 9],
    ['Light', 'lamp', 4],
  ],
}
const TABLEWARE: Kit = {
  category: 'Kitchen',
  sections: [
    ['Plates', 'plate', 6],
    ['Cups', 'mug', 7],
  ],
}
const SOFA: Kit = {
  category: 'Living',
  sections: [
    ['Cushions', 'cushion', 8],
    ['Throw', 'throw', 5],
  ],
}
const OUTFIT: Kit = {
  category: 'Clothing',
  sections: [
    ['Top', 'shirt', 8],
    ['Bottom', 'trousers', 6],
  ],
}
const DECOR: Kit = {
  category: 'Living',
  sections: [
    ['Vase', 'vase', 6],
    ['Lamp', 'lamp', 5],
  ],
}
const BASICS: Kit = {
  category: 'Clothing',
  sections: [['T-shirts', 'shirt', 30]],
}
const GIFT: Kit = {
  category: 'Kitchen',
  sections: [
    ['Plate', 'plate', 1],
    ['Cup', 'mug', 1],
  ],
}

const TITLES: [name: string, kit: Kit][] = [
  ['Dining room for six', DINING],
  ['Breakfast for two', TABLEWARE],
  ['Sofa refresh', SOFA],
  ['Weekend outfit', OUTFIT],
  ['Build your own wardrobe', BASICS],
  ['Starter gift box', GIFT],
  [
    'Everything you need for a first apartment: table, chairs and a lamp that go together',
    DINING,
  ],
  ['Summer in the city', OUTFIT],
  ['Reading corner', DECOR],
  ['Breakfast for four', TABLEWARE],
  ['Dining room for two', DINING],
  ['Dining room for four', DINING],
  ['Coffee corner', TABLEWARE],
  ['Guest room', SOFA],
  ['Hallway', DECOR],
  ['Window sill', DECOR],
  ['Work from home', DECOR],
  ['Office outfit', OUTFIT],
  ['Rainy day outfit', OUTFIT],
  ['Festival outfit', OUTFIT],
  ['Dinner party for eight', TABLEWARE],
  ['Tea for two', TABLEWARE],
  ['Winter sofa', SOFA],
  ['Summer sofa', SOFA],
  ['Children’s room', SOFA],
  ['Balcony', DINING],
  ['Garden table', DINING],
  ['Student kitchen', TABLEWARE],
  ['Moving in', DECOR],
  ['Housewarming gift', DECOR],
  ['Autumn outfit', OUTFIT],
  ['Capsule wardrobe', OUTFIT],
]

const FIRST_BUNDLE = 501

/** The hard cases: a product without a picture, and one that a market lacks. */
const withHardCases = (product: Product, index: number): Product => {
  if (index === 2) return { ...product, notIn: ['Norway', 'Switzerland'] }
  if (index === 4) return { ...product, picture: undefined }
  return product
}

export const bundles: Bundle[] = TITLES.map(([name, kit], index) => {
  const id = FIRST_BUNDLE + index
  return {
    id,
    name,
    category: kit.category,
    notIn: name === 'Weekend outfit' ? ['Norway', 'Switzerland'] : undefined,
    sections: kit.sections.map(([section, shape, count], position) => {
      const pool = POOL[shape]
      const from = (index * 3) % (pool.length - count + 1)
      const products = pool.slice(from, from + count)
      return {
        id: id * 10 + position,
        name: section,
        products: index === 0 ? products.map(withHardCases) : products,
      }
    }),
  }
})

export const categories = [
  ...new Set(bundles.map((bundle) => bundle.category)),
].sort()

/** With one product in each section, there is nothing to order. */
export const isFixed = (bundle: Bundle) =>
  bundle.sections.every((section) => section.products.length < 2)

const idsOf = (section: Section) => section.products.map(({ id }) => id)

export const centrasOrder = (bundle: Bundle): Orders[number] =>
  Object.fromEntries(
    bundle.sections.map((section) => [section.id, idsOf(section)]),
  )

const reversed = (bundle: Bundle): Orders[number] =>
  Object.fromEntries(
    bundle.sections.map((section) => [section.id, idsOf(section).reverse()]),
  )

export const MISSING_PRODUCT = 3987
export const MISSING_BUNDLE = 612

/** The first bundle has a missing product, and three that are new. */
const partlySaved = (bundle: Bundle): Orders[number] =>
  Object.fromEntries(
    bundle.sections.map((section) => {
      const ids = idsOf(section)
      if (section.name !== 'Chairs') return [section.id, ids]
      const [first, second, third, ...rest] = ids.slice(0, -3)
      const saved = [third, MISSING_PRODUCT, first, second, ...rest]
      return [section.id, saved.filter((id) => id !== undefined)]
    }),
  )

export const savedOrders: Orders = Object.fromEntries([
  ...bundles
    .slice(0, 5)
    .filter((_, index) => index !== 1)
    .map((bundle, index) => [
      bundle.id,
      index === 0 ? partlySaved(bundle) : reversed(bundle),
    ]),
  [MISSING_BUNDLE, { 1: [4100, 4101] }],
])

const isObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The ones of the page before. Another plugin could have written them. */
export const readOrders = (value: unknown): Orders | undefined => {
  const isOrder = (ids: unknown) =>
    Array.isArray(ids) && ids.every(Number.isSafeInteger)
  return isObject(value) &&
    Object.values(value).every(
      (sections) =>
        isObject(sections) && Object.values(sections).every(isOrder),
    )
    ? (value as Orders)
    : undefined
}

/** Saved products keep their place, missing ones too. New ones go at the end. */
export const itemsOf = (section: Section, saved?: number[]): Item[] => {
  if (!saved) {
    return section.products.map((product) => ({
      id: product.id,
      product,
      state: 'ok',
    }))
  }
  const byId = new Map(section.products.map((product) => [product.id, product]))
  return [
    ...saved.map((id): Item => {
      const product = byId.get(id)
      return { id, product, state: product ? 'ok' : 'missing' }
    }),
    ...section.products
      .filter(({ id }) => !saved.includes(id))
      .map((product): Item => ({ id: product.id, product, state: 'new' })),
  ]
}

export const nameOf = ({ id, product }: Item) =>
  product?.name ?? `Product ${id}`

export const detailOf = ({ product }: Pick<Item, 'product'>) =>
  product && `${product.variant}, ${product.number}`

export const labelOf = ({ id, product }: Item) =>
  product ? `${product.name}, ${product.variant}` : `Product ${id}`

export const plural = (count: number, one: string) =>
  `${count} ${one}${count === 1 ? '' : 's'}`

/** "10 products, 3 new, 1 missing", without what there is none of. */
export const summaryOf = (states: (Item['state'] | undefined)[]) => {
  const count = (state: Item['state']) =>
    states.filter((one) => one === state).length
  const fresh = count('new')
  const missing = count('missing')
  return [
    plural(states.length, 'product'),
    fresh > 0 && `${fresh} new`,
    missing > 0 && `${missing} missing`,
  ]
    .filter(Boolean)
    .join(', ')
}
