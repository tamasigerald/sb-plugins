import { describe, expect, it } from 'vitest'
import { readSavedTexts, toSave } from '../src/saved-texts'

it.each([undefined, null, ''])('has no texts when %s is saved', (content) => {
  expect(readSavedTexts(content)).toEqual([])
})

it('reads the texts in their order', () => {
  expect(
    readSavedTexts({ format: 1, texts: ['Free returns', 'Made in Porto'] }),
  ).toEqual(['Free returns', 'Made in Porto'])
})

it('accepts what someone else adds next to them', () => {
  expect(readSavedTexts({ format: 1, texts: ['A'], _uid: 'x' })).toEqual(['A'])
})

describe('what it can’t read', () => {
  it.each([
    ['a text', 'Free returns'],
    ['a number', 7],
    ['a list without a format', ['Free returns']],
    ['another plugin’s data', { value: 'red' }],
    ['no texts', { format: 1 }],
    ['one text instead of a list', { format: 1, texts: 'A' }],
    ['one text that isn’t one', { format: 1, texts: ['A', 2] }],
    ['a format that never existed', { format: 0, texts: ['A'] }],
    ['a format that isn’t a number', { format: '2', texts: ['A'] }],
  ])('%s', (_, content) => {
    expect(readSavedTexts(content)).toBe('unreadable')
  })

  it('a newer format', () => {
    expect(readSavedTexts({ format: 2, lines: [] })).toBe('newer')
  })
})

it('saves the format and the texts, without empty ones or spaces around', () => {
  expect(toSave([' Free returns ', '', '  ', 'Made in Porto'])).toEqual({
    format: 1,
    texts: ['Free returns', 'Made in Porto'],
  })
  expect(toSave([''])).toEqual({ format: 1, texts: [] })
})
