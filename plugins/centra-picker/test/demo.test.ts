import type { Product } from 'sb-centra-client'
import {
  demoBrands,
  demoCategories,
  demoCollections,
  demoProducts,
} from 'ui/demo/catalogue'
import { demoProxy } from 'ui/demo/proxy'
import { FACTS, TYPES } from 'ui/lib/item-types'
import { describe, expect, it } from 'vitest'

const DETAILS = ['brand', 'collection', 'category', 'attributes', 'price']
const LISTS = {
  product: demoProducts,
  category: demoCategories,
  brand: demoBrands,
  collection: demoCollections,
}

describe('the invented proxy', () => {
  it.each(TYPES)(
    'gives the items of the type %s by their IDs',
    async (type) => {
      const ids = LISTS[type].map(({ id }) => id).slice(0, 2)
      expect(ids).toHaveLength(2)
      const answer = await demoProxy(
        `${FACTS[type].route}?ids=${[...ids, 999_999]}`,
      )
      expect(answer).toMatchObject({
        items: ids.map((id) => ({ id })),
        missing: [999_999],
      })
    },
  )

  it('supports every type', async () => {
    expect(await demoProxy('health')).toMatchObject({
      ok: true,
      supports: { brands: true, collections: true },
    })
  })

  it('gives of a product only what is asked for', async () => {
    const detailsOf = async (query: string) => {
      const { items } = (await demoProxy(
        `products?ids=${demoProducts[0]?.id}&${query}`,
      )) as { items: Product[] }
      return Object.keys(items[0] ?? {}).filter((name) =>
        DETAILS.includes(name),
      )
    }
    expect(await detailsOf('')).toEqual([])
    expect(await detailsOf('include=brand')).toEqual(['brand'])
    expect(await detailsOf('priceList=1')).toEqual(['price'])
  })

  it('gives a page of a list, and the brand of a product', async () => {
    expect(await demoProxy('categories?limit=1')).toMatchObject({
      items: [demoCategories[0]],
      total: demoCategories.length,
    })
    expect(await demoProxy('products?ids=4107&include=brand')).toMatchObject({
      items: [{ brand: demoBrands[0] }],
    })
  })

  it('searches the products, and filters them by each type', async () => {
    const found = async (query: string) =>
      (await demoProxy(`products?${query}&limit=100`)) as {
        items: Product[]
        total: number
      }
    const chairs = await found('search=dining%20chair')
    expect(chairs.items.length).toBeGreaterThan(1)
    for (const { name } of chairs.items) expect(name).toMatch(/dining chair/i)
    for (const type of ['category', 'brand', 'collection'] as const) {
      const [one] = LISTS[type]
      const some = await found(`${FACTS[type].route}=${one?.id}`)
      expect(some.total, type).toBeGreaterThan(0)
      expect(some.total, type).toBeLessThan(demoProducts.length)
    }
    expect((await found('search=zzz')).total).toBe(0)
  })

  it('refuses what it doesn’t have', async () => {
    await expect(demoProxy('campaigns')).rejects.toThrow('/campaigns')
  })
})
