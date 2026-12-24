import type { Bundle } from 'sb-centra-client'
import * as invented from 'ui/demo/products'
import { describe, expect, it } from 'vitest'
import { demoBundles } from '../src/demo/products'
import { demoProxy } from '../src/demo/proxy'

const DETAILS = ['brand', 'collection', 'category', 'attributes', 'price']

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

  it('gives of each product only what is asked for', async () => {
    const detailsOf = async (query: string) => {
      const { sections } = (await demoProxy(`bundles/501?${query}`)) as Bundle
      const product = sections[0]?.products[0] ?? {}
      return Object.keys(product).filter((name) => DETAILS.includes(name))
    }
    expect(await detailsOf('')).toEqual([])
    expect(await detailsOf('include=brand')).toEqual(['brand'])
    expect(await detailsOf('include=collection')).toEqual(['collection'])
    expect(await detailsOf('include=category')).toEqual(['category'])
    expect(await detailsOf('attributes=care')).toEqual(['attributes'])
    expect(await detailsOf('priceList=1')).toEqual(['price'])
  })

  it('refuses what it doesn’t have', async () => {
    await expect(demoProxy('bundles/1')).rejects.toMatchObject({
      problem: 'gone',
    })
    await expect(demoProxy('brands')).rejects.toThrow('/brands')
  })
})
