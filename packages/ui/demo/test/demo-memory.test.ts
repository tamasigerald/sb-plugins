import { describe, expect, it } from 'vitest'
import { readOrders, savedOrders } from '../src/data'
import { readStates } from '../src/states'

const STATES = { field: 'down', list: 'error', bundle: 'ready', qa: true }

// What the demo reads back when the modal opens or closes. Another plugin could
// have written it.
const again = (value: unknown) => JSON.parse(JSON.stringify(value))

describe('the orders of the page before', () => {
  it('are the same when the demo wrote them', () => {
    expect(readOrders(again(savedOrders))).toEqual(savedOrders)
    expect(readOrders({})).toEqual({})
  })

  it.each([
    [undefined],
    [null],
    ['orders'],
    [[]],
    [{ 1: null }],
    [{ 1: [2] }],
    [{ 1: { 2: 3 } }],
    [{ 1: { 2: ['3'] } }],
    [{ 1: { 2: [3.5] } }],
  ])('aren’t used when they are %j', (value) => {
    expect(readOrders(value)).toBeUndefined()
  })
})

describe('the states of the page before', () => {
  it('are the same when the demo wrote them', () => {
    expect(readStates(again(STATES))).toEqual(STATES)
  })

  it.each([
    [undefined],
    [null],
    [{}],
    [{ ...STATES, field: 'constructor' }],
    [{ ...STATES, list: 1 }],
    [{ ...STATES, bundle: 'other' }],
    [{ ...STATES, qa: 'yes' }],
  ])('aren’t used when they are %j', (value) => {
    expect(readStates(value)).toBeUndefined()
  })
})
