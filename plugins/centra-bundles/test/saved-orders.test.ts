import { describe, expect, it } from 'vitest'
import { readSavedOrders } from '../src/saved-orders'

const SAVED = {
  format: 1,
  bundles: [{ id: 501, sections: [{ id: 12, products: [102, 101] }] }],
}

describe('the saved orders', () => {
  it('are read as #3 says', () => {
    expect(readSavedOrders(SAVED)).toEqual(SAVED)
  })

  it('have the first one of a bundle or a section that is twice', () => {
    const [bundle] = SAVED.bundles
    const twice = {
      ...bundle,
      sections: [...(bundle?.sections ?? []), { id: 12, products: [103] }],
    }
    const other = { id: 502, sections: [{ id: 12, products: [103] }] }
    expect(
      readSavedOrders({
        format: 1,
        bundles: [twice, other, { id: 501, sections: [] }],
      }),
    ).toEqual({ format: 1, bundles: [bundle, other] })
  })

  it('have a product of a section once, where it is first', () => {
    const products = [102, 101, 102, 103, 101]
    expect(
      readSavedOrders({
        format: 1,
        bundles: [{ id: 501, sections: [{ id: 12, products }] }],
      }),
    ).toEqual({
      format: 1,
      bundles: [{ id: 501, sections: [{ id: 12, products: [102, 101, 103] }] }],
    })
  })

  it.each([undefined, null, ''])(
    'are none in a new field, with %j',
    (content) => {
      expect(readSavedOrders(content)).toEqual({ format: 1, bundles: [] })
    },
  )

  it.each([
    ['a text', 'orders'],
    ['a number', 7],
    ['a list', [SAVED]],
    ['another plugin’s data', { items: [1] }],
    ['no format', { bundles: SAVED.bundles }],
    ['a format that is a text', { ...SAVED, format: '2' }],
    ['a format that never existed', { ...SAVED, format: 0 }],
    ['no bundles', { format: 1 }],
    ['a bundle that is nothing', { format: 1, bundles: [null] }],
    ['a bundle without an ID', { format: 1, bundles: [{ sections: [] }] }],
    ['an ID that is 0', { format: 1, bundles: [{ id: 0, sections: [] }] }],
    ['a bundle without sections', { format: 1, bundles: [{ id: 501 }] }],
    [
      'a section that is nothing',
      { format: 1, bundles: [{ id: 501, sections: [null] }] },
    ],
    [
      'a section without an ID',
      { format: 1, bundles: [{ id: 501, sections: [{ products: [102] }] }] },
    ],
    [
      'one wrong ID among right ones',
      {
        format: 1,
        bundles: [
          ...SAVED.bundles,
          { id: 502, sections: [{ id: 13, products: [103, '104'] }] },
        ],
      },
    ],
  ])('can’t be read from %s', (_, content) => {
    expect(readSavedOrders(content)).toBe('unreadable')
  })

  it('aren’t guessed from a format of a newer version', () => {
    expect(readSavedOrders({ format: 2, orders: {} })).toBe('newer')
  })
})

// Format 1 is the first one, so these older formats are invented.
describe('an older format', () => {
  const older = Object.freeze({ format: -1, ids: [501] })
  const conversions = {
    [-1]: (data: object) => ({
      format: 0,
      bundleIds: (data as typeof older).ids,
    }),
    0: (data: object) => ({
      format: 1,
      bundles: (data as { bundleIds: number[] }).bundleIds.map((id) => ({
        id,
        sections: [],
      })),
    }),
  }

  it('is converted one format at a time', () => {
    expect(readSavedOrders(older, conversions)).toEqual({
      format: 1,
      bundles: [{ id: 501, sections: [] }],
    })
  })

  it('can’t be read when a conversion doesn’t go forward', () => {
    expect(readSavedOrders(older, { [-1]: () => older })).toBe('unreadable')
  })
})
