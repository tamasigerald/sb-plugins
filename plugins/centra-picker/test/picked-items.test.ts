import { TYPES } from 'ui/lib/item-types'
import { describe, expect, it } from 'vitest'
import { readSelection } from '../src/saved-selection'
import { idsToAsk, pickedItems, savedItems } from '../store/picked-items'

const item = (id: number) => ({ id, name: `Item ${id}`, media: [{ id }] })
/** Centra's answer, in Centra's order. */
const ANSWER = [101, 102, 103].map(item)

const saved = (...ids: unknown[]) => ({
  format: 1,
  type: 'product',
  items: ids.map((id) => ({ id })),
})

const pickedOf = (selection: unknown, answer = ANSWER) =>
  pickedItems(selection, 'product', answer).map(({ id }) => id)

describe('the picked items', () => {
  it('are in the editor’s order, whatever the order of the answer', () => {
    const selection = saved(103, 101, 102)
    expect(pickedOf(selection)).toEqual([103, 101, 102])
    expect(pickedOf(selection, ANSWER.toReversed())).toEqual([103, 101, 102])
  })

  it('are without a missing one', () => {
    expect(pickedOf(saved(103, 999, 101))).toEqual([103, 101])
    expect(pickedOf(saved(103, 101), [])).toEqual([])
  })

  it('are only the picked ones', () => {
    expect(pickedOf(saved(102))).toEqual([102])
  })

  it('are there once, whether the story or Centra repeats one', () => {
    expect(pickedOf(saved(103, 101, 103, 101))).toEqual([103, 101])
    expect(pickedOf(saved(103, 101), [...ANSWER, item(103)])).toEqual([
      103, 101,
    ])
  })
})

// The names of the IDs are the ones of centra.dev: `id` in the Storefront API,
// and in the Checkout API the type, next to the IDs of other types. That API
// gives them as texts, and inside some lists as numbers.
describe.each<[string, (id: number) => number | string]>([
  ['numbers', (id) => id],
  ['texts', String],
])('with IDs that are %s', (_, toId) => {
  it.each(TYPES)('works with a %s of each API', (type) => {
    const selection = { ...saved(103, 999, 101), type }
    const inStorefront = [101, 102, 103].map((id) => ({
      id: toId(id),
      name: `Item ${id}`,
    }))
    expect(pickedItems(selection, type, inStorefront)).toEqual([
      inStorefront[2],
      inStorefront[0],
    ])
    const inCheckout = [101, 102, 103].map((id) => ({
      product: toId(1),
      category: toId(1),
      brand: toId(1),
      collection: toId(1),
      [type]: toId(id),
    }))
    expect(pickedItems(selection, type, inCheckout)).toEqual([
      inCheckout[2],
      inCheckout[0],
    ])
  })
})

describe('the IDs to ask Centra for', () => {
  it('are the picked ones, once and in parts', () => {
    const selection = saved(5, 4, 5, 3, 2, 1)
    expect(idsToAsk(selection, 'product', 2)).toEqual([[5, 4], [3, 2], [1]])
    expect(idsToAsk(selection, 'product', 5)).toEqual([[5, 4, 3, 2, 1]])
    expect(idsToAsk(selection, 'product')).toEqual([[5, 4, 3, 2, 1]])
  })

  it('are only the ones that Centra can have, because it refuses the others', () => {
    const highest = 2 ** 31 - 1
    const selection = saved(5, highest + 1, highest)
    expect(idsToAsk(selection, 'product')).toEqual([[5, highest]])
  })

  it.each([
    ['nothing saved', undefined],
    ['an empty selection', saved()],
    ['a newer format', { ...saved(101), format: 2 }],
    ['another type', { ...saved(101), type: 'brand' }],
  ])('are no part at all with %s, so nothing is asked', (_, selection) => {
    expect(idsToAsk(selection, 'product', 2)).toEqual([])
    expect(idsToAsk(selection, 'product')).toEqual([])
  })
})

const RIGHT = saved(103, 101)
const withItem = (value: unknown) => ({
  ...RIGHT,
  items: [...RIGHT.items, value],
})

describe('the store and the plugin', () => {
  it.each<[string, unknown]>([
    ['a field that isn’t in the story', undefined],
    ['a field that was never saved', ''],
    ['null', null],
    ['an empty selection', saved()],
    ['a selection', RIGHT],
    ['a repeated item', saved(103, 101, 103)],
    ['another type', { ...RIGHT, type: 'category' }],
    ['every copy', withItem({ id: 7, uri: 'a', name: 'A', productNumber: '' })],
    [
      'the copies of a repeated item',
      {
        ...RIGHT,
        items: [
          { id: 7, uri: 'a' },
          { id: 7, uri: 'b' },
        ],
      },
    ],
    ['data of another version', { ...RIGHT, more: true }],
    ['the highest ID', saved(Number.MAX_SAFE_INTEGER)],
    // What neither of them may read.
    ['a text', 'women/shoes'],
    ['a number', 7],
    ['a list', [RIGHT]],
    ['an empty list', []],
    ['another plugin’s data', { format: 1, bundles: [] }],
    ['no format', { ...RIGHT, format: undefined }],
    ['a newer format', { ...RIGHT, format: 2 }],
    ['an older format', { ...RIGHT, format: 0 }],
    ['a format that is a text', { ...RIGHT, format: '1' }],
    ['no type', { ...RIGHT, type: undefined }],
    ['a type that doesn’t exist', { ...RIGHT, type: 'campaign' }],
    ['a name that every object has', { ...RIGHT, type: 'toString' }],
    ['no items', { format: 1, type: 'product' }],
    ['items that aren’t a list', { ...RIGHT, items: { 0: { id: 103 } } }],
    ['an item that is nothing', withItem(null)],
    ['an item that is a plain ID', withItem(102)],
    ['an item without an ID', withItem({ uri: 'a' })],
    ['an ID that is a text', withItem({ id: '102' })],
    ['an ID that is 0', withItem({ id: 0 })],
    ['a negative ID', withItem({ id: -1 })],
    ['an ID with decimals', withItem({ id: 1.5 })],
    ['an ID that is too high', withItem({ id: 2 ** 53 })],
    ['a URI that isn’t a text', withItem({ id: 102, uri: 7 })],
    ['a name that is null', withItem({ id: 102, name: null })],
    ['a number that isn’t a text', withItem({ id: 102, productNumber: 1 })],
  ])('read the same with %s', (_, content) => {
    const read = readSelection(content)
    for (const type of TYPES) {
      const seen =
        typeof read === 'object' && read.type === type ? read.items : []
      expect(savedItems(content, type)).toEqual(seen)
      const answer = [101, 103, 7, 102].map(item)
      const ids = seen.map(({ id }) => id)
      expect(pickedItems(content, type, answer).map(({ id }) => id)).toEqual(
        ids.filter((id) => answer.some((one) => one.id === id)),
      )
    }
  })

  it('can both read something of these, and refuse the rest', () => {
    expect(savedItems(RIGHT, 'product')).toEqual([{ id: 103 }, { id: 101 }])
    expect(readSelection(withItem(null))).toBe('unreadable')
    expect(readSelection({ ...RIGHT, format: 2 })).toBe('newer')
  })
})

it('changes nothing of what it gets, and loses nothing of an item', () => {
  const selection = withItem({ id: 103, uri: 'hat' })
  const before = structuredClone({ selection, ANSWER })
  const picked = pickedItems(selection, 'product', ANSWER)
  savedItems(selection, 'product')
  idsToAsk(selection, 'product', 1)
  expect({ selection, ANSWER }).toEqual(before)
  expect(picked[0]).toBe(ANSWER[2])
})
