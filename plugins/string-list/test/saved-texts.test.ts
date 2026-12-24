import { describe, expect, it } from 'vitest'
import { readSavedTexts, toSave } from '../src/saved-texts'

it.each([undefined, null, ''])('has no texts when %s is saved', (content) => {
  expect(readSavedTexts(content)).toEqual({ texts: [], unsaved: [] })
})

it('reads the texts in their order', () => {
  expect(
    readSavedTexts({ format: 1, texts: ['Free returns', 'Made in Porto'] }),
  ).toEqual({ texts: ['Free returns', 'Made in Porto'], unsaved: [] })
})

it('reads the texts with errors that blockSaving kept', () => {
  expect(
    readSavedTexts({ format: 1, texts: [], unsaved: ['Daphne', 'Elm'] }),
  ).toEqual({ texts: [], unsaved: ['Daphne', 'Elm'] })
})

it('accepts what someone else adds next to them', () => {
  expect(readSavedTexts({ format: 1, texts: ['A'], _uid: 'x' })).toEqual({
    texts: ['A'],
    unsaved: [],
  })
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
    [
      'one unsaved text instead of a list',
      { format: 1, texts: [], unsaved: 'A' },
    ],
    ['no list of unsaved texts', { format: 1, texts: [], unsaved: null }],
    [
      'an unsaved text that isn’t one',
      { format: 1, texts: [], unsaved: ['A', 2] },
    ],
    // The plugin never saves both, and showing one would lose the other.
    ['both kinds of texts', { format: 1, texts: ['A'], unsaved: ['B'] }],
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
  const texts = [' Free returns ', '', '  ', 'Made in Porto']
  const clean = ['Free returns', 'Made in Porto']
  expect(toSave({ texts, unsaved: [] })).toEqual({ format: 1, texts: clean })
  expect(toSave({ texts: [], unsaved: texts })).toEqual({
    format: 1,
    texts: [],
    unsaved: clean,
  })
  expect(toSave({ texts: [''], unsaved: [] })).toEqual({ format: 1, texts: [] })
})
