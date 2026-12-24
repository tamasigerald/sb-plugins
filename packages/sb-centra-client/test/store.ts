// An invented store. Each API's server in this folder answers from it, so every
// adapter is tested with the same catalogue.

export type StoreProduct = {
  id: number
  name: string
  variant: string
  productNumber: string
  uri: string
  /** The name in other languages, by their code without capital letters. */
  translations: Record<string, string>
  createdAt: string
  /** Centra lists a product in Preview only inside its bundles, and an inactive one nowhere. */
  state: 'active' | 'preview' | 'inactive'
  markets: number[]
  pictures: { url: string; altText: string | null }[]
  brand?: number
  collection?: number
  category?: number
  attributes: StoreAttribute[]
  /** By the ID of the price list. `discounted` is what a campaign asks for in market 1. */
  prices: Record<number, { value: number; discounted?: number }>
  bundle?: {
    type: 'fixed' | 'flexible'
    sections: { id: number; quantity: number; products: number[] }[]
  }
}

export type StoreAttribute = {
  key: string
  elements: (
    | { kind: 'text'; key: string; value: string }
    | { kind: 'choice'; key: string; name: string; value: string }
    | { kind: 'image' | 'file'; key: string; url: string | null }
  )[]
}

type StoreItem = { id: number; name: string; uri: string; markets: number[] }

export type Store = {
  /** Their codes. */
  languages: string[]
  markets: { id: number; name: string }[]
  products: StoreProduct[]
  categories: (Omit<StoreItem, 'name'> & { name: string[] })[]
  /** Centra chooses the ones of a market by their products. */
  brands: Omit<StoreItem, 'markets'>[]
  collections: StoreItem[]
}

const ALL_MARKETS = [1, 2, 3]

const product = (
  id: number,
  name: string,
  more: Partial<StoreProduct> = {},
): StoreProduct => ({
  id,
  name,
  variant: '',
  productNumber: `EX-${id}`,
  uri: `${name.toLowerCase().replaceAll(' ', '-')}-${id}`,
  translations: {},
  createdAt: '2026-01-10 10:00:00',
  state: 'active',
  markets: ALL_MARKETS,
  pictures: [],
  attributes: [],
  prices: {},
  ...more,
})

const items = (count: number, name: string): StoreItem[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `${name} ${String(index + 1).padStart(3, '0')}`,
    uri: `${name.toLowerCase()}-${index + 1}`,
    markets: ALL_MARKETS,
  }))

/** 250 plain products, more than two of Centra's longest pages, and the ones below. */
export const store: Store = {
  // ISO keeps both parts of the first one for private use.
  languages: ['qaa-XA', 'sv'],
  markets: [
    { id: 1, name: 'North' },
    { id: 2, name: 'South' },
    { id: 3, name: 'Outlet' },
  ],
  products: [
    product(101, 'Example shirt', {
      variant: 'Blue',
      uri: 'example-shirt-blue',
      translations: { sv: 'Exempelskjorta' },
      createdAt: '2026-03-02 09:00:00',
      markets: [1],
      pictures: [
        { url: 'https://example.com/shirt.jpg', altText: 'A blue shirt' },
        { url: 'https://example.com/shirt-back.jpg', altText: null },
      ],
      brand: 5,
      collection: 7,
      category: 3,
      attributes: [
        {
          key: 'care',
          elements: [{ kind: 'text', key: 'text', value: 'Wash cold' }],
        },
        {
          key: 'swatch',
          elements: [
            { kind: 'text', key: 'hex', value: '#0000ff' },
            {
              kind: 'image',
              key: 'image',
              url: 'https://example.com/blue.png',
            },
            { kind: 'file', key: 'sheet', url: null },
            { kind: 'choice', key: 'dark', name: 'Yes', value: '1' },
          ],
        },
      ],
      prices: { 8: { value: 20 }, 9: { value: 10, discounted: 7 } },
    }),
    product(102, 'Example trousers', {
      createdAt: '2026-03-01 09:00:00',
      markets: [2, 3],
      brand: 6,
      category: 3,
    }),
    product(103, 'Hidden scarf', { state: 'preview', markets: [1], brand: 8 }),
    product(104, 'Retired hat', { state: 'inactive', brand: 9 }),
    product(501, 'Example outfit', {
      createdAt: '2026-03-03 09:00:00',
      markets: [1, 2],
      category: 3,
      bundle: {
        type: 'flexible',
        sections: [
          { id: 12, quantity: 1, products: [103, 102, 101] },
          { id: 11, quantity: 2, products: [104] },
        ],
      },
    }),
    product(502, 'Example gift box', {
      createdAt: '2026-02-01 09:00:00',
      bundle: {
        type: 'fixed',
        sections: [{ id: 13, quantity: 1, products: [101] }],
      },
    }),
    ...Array.from({ length: 250 }, (_, index) =>
      product(1001 + index, 'Plain sock'),
    ),
  ],
  categories: items(120, 'Category').map((item) =>
    item.id === 3
      ? { ...item, name: ['Women', 'Shirts'], uri: 'women/shirts' }
      : { ...item, name: [item.name] },
  ),
  brands: items(230, 'Brand').map(({ markets, ...brand }) => brand),
  collections: items(110, 'Collection'),
}
