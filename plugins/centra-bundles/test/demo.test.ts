import * as invented from 'ui/demo/products'
import { describe, expect, it } from 'vitest'
import { demoBundles } from '../src/demo/products'
import { demoProxy } from '../src/demo/proxy'

// Every screen and its tests read these, so they can't be a copy of others.
it('has the products of the demo of packages/ui, in the same order', () => {
  const toIds = (bundles: typeof invented.bundles | typeof demoBundles) =>
    bundles.map(({ id, name, sections }) => ({
      id,
      name,
      sections: sections.map((section) => ({
        id: section.id,
        products: section.products.map((product) => [product.id, product.name]),
      })),
    }))
  expect(demoBundles.length).toBeGreaterThan(0)
  expect(toIds(demoBundles)).toEqual(toIds(invented.bundles))
})

describe('the invented proxy', () => {
  it('gives the bundles in pages, without their sections', async () => {
    const { sections: _, ...second } = demoBundles[1] ?? { sections: [] }
    expect(await demoProxy('products?page=2&limit=1')).toEqual({
      items: [second],
      page: 2,
      lastPage: demoBundles.length,
      total: demoBundles.length,
    })
  })

  it('supports bundles', async () => {
    expect(await demoProxy('health')).toMatchObject({
      ok: true,
      supports: { bundles: true },
    })
  })

  it('refuses what it doesn’t have', async () => {
    await expect(demoProxy('brands')).rejects.toThrow('/brands')
  })
})
