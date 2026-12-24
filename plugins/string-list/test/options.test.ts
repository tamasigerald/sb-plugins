import { describe, expect, it } from 'vitest'
import { readOptions } from '../src/options'

it('has no limits, and looks for new versions, when nothing is written', () => {
  const nothing = {
    options: { blockSaving: false, updates: true },
    problem: undefined,
  }
  expect(readOptions({})).toEqual(nothing)
  // Storyblok adds the names of the options without a value.
  expect(
    readOptions({ maxRows: '', maxLength: ' ', blockSaving: '', updates: '' }),
  ).toEqual(nothing)
})

it('reads both limits', () => {
  expect(readOptions({ maxRows: '5', maxLength: ' 120 ' })).toEqual({
    options: { maxRows: 5, maxLength: 120, blockSaving: false, updates: true },
    problem: undefined,
  })
})

describe.each(['maxRows', 'maxLength'] as const)('the option %s', (name) => {
  it.each(['0', '-1', '2.5', '1e3', 'five', '5 rows', '10001', '99999999'])(
    'can’t be "%s", which sets no limit',
    (value) => {
      const { options, problem } = readOptions({ [name]: value })
      expect(options[name]).toBeUndefined()
      expect(problem).toBe(
        `The option ${name} is wrong, so there is no limit. Ask your developer to set it to a whole number from 1 to 10000, or to leave it empty.`,
      )
    },
  )

  it('can be 1 and 10000', () => {
    expect(readOptions({ [name]: '1' }).options[name]).toBe(1)
    expect(readOptions({ [name]: '10000' }).options[name]).toBe(10_000)
  })
})

describe('the option blockSaving', () => {
  it.each([
    ['on', true],
    [' ON ', true],
    ['off', false],
    ['OFF', false],
  ])('with "%s" is %s', (blockSaving, expected) => {
    const { options, problem } = readOptions({ blockSaving })
    expect(options.blockSaving).toBe(expected)
    expect(problem).toBeUndefined()
  })

  it.each(['yes', 'true', '1', 'on off'])(
    'is off with "%s", and says so',
    (blockSaving) => {
      const { options, problem } = readOptions({ blockSaving })
      expect(options.blockSaving).toBe(false)
      expect(problem).toBe(
        'The option blockSaving is wrong, so it is off. Ask your developer to set it to on, or to leave it empty.',
      )
    },
  )
})

describe('the option updates', () => {
  it.each(['off', ' OFF '])('is off with "%s"', (updates) => {
    expect(readOptions({ updates })).toEqual({
      options: { blockSaving: false, updates: false },
      problem: undefined,
    })
  })

  it('is also off with another text, and says so', () => {
    const { options, problem } = readOptions({ updates: 'no' })
    expect(options.updates).toBe(false)
    expect(problem).toBe(
      'The option updates is wrong. Ask your developer to set it to off, or to leave it empty.',
    )
  })
})

it('shows one problem at a time', () => {
  expect(readOptions({ maxRows: 'x', updates: 'no' }).problem).toMatch(
    /^The option maxRows/,
  )
})
