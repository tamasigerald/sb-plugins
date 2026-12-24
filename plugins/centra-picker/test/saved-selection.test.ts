import { describe, expect, it } from 'vitest'
import { readSelection } from '../src/saved-selection'

describe('what a story saves', () => {
  it.each([undefined, null, ''])('is nothing yet: %j', (content) => {
    expect(readSelection(content)).toEqual({ items: [] })
  })

  it.each([
    ['product', { id: 4100, uri: 'chair', name: 'Chair', productNumber: 'C1' }],
    ['category', { id: 7, uri: 'women/shoes' }],
    ['brand', { id: 1, name: 'Example Home' }],
    ['collection', { id: 2 }],
  ])('is a selection of one type: %s', (type, item) => {
    expect(readSelection({ format: 1, type, items: [item] })).toEqual({
      type,
      items: [item],
    })
  })

  it('has each item once', () => {
    const items = [{ id: 7, uri: 'a' }, { id: 8 }, { id: 7 }]
    expect(readSelection({ format: 1, type: 'brand', items })).toEqual({
      type: 'brand',
      items: [{ id: 7, uri: 'a' }, { id: 8 }],
    })
  })

  it.each([
    ['another plugin’s data', { format: 1, bundles: [] }],
    ['a text', 'women/shoes'],
    ['a list', [{ id: 7 }]],
    ['no format', { type: 'brand', items: [] }],
    ['a format that isn’t a number', { format: '1', type: 'brand', items: [] }],
    ['a type that doesn’t exist', { format: 1, type: 'campaign', items: [] }],
    [
      'a name that every object has',
      { format: 1, type: 'toString', items: [] },
    ],
    ['no items', { format: 1, type: 'brand' }],
    ['an ID in text', { format: 1, type: 'brand', items: [{ id: '7' }] }],
    [
      'an ID that can’t exist',
      { format: 1, type: 'brand', items: [{ id: 0 }] },
    ],
    ['an ID with decimals', { format: 1, type: 'brand', items: [{ id: 1.5 }] }],
    ['a newer format in text', { format: '2', type: 'brand', items: [] }],
    ['a plain ID', { format: 1, type: 'brand', items: [7] }],
    [
      'a copy that isn’t a text',
      { format: 1, type: 'brand', items: [{ id: 7, uri: { a: 1 } }] },
    ],
  ])('can’t be read when it is %s', (_, content) => {
    expect(readSelection(content)).toBe('unreadable')
  })

  it('is told apart when a newer version saved it', () => {
    expect(readSelection({ format: 2, picks: [] })).toBe('newer')
  })
})
