import { describe, expect, it } from 'vitest'
import { demoBundles } from '../src/demo/products'
import { demoProxy } from '../src/demo/proxy'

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
