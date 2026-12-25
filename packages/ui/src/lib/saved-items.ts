import { COPIES, type Copies, type ItemType } from './item-types'

/** An item in a story. ADR 3 explains it: its ID, and copies only on request. */
export type SavedItem = { id: number } & Copies

/** The items of one type. Without a type, nothing was ever picked. */
export type Selection = { type?: ItemType; items: SavedItem[] }

/** Why saved data can't be used: it isn't ours, or a newer version wrote it. */
export type SavedProblem = 'unreadable' | 'newer'

export const SAVED_PROBLEMS: Record<SavedProblem, string> = {
  unreadable:
    'What is saved here can’t be read, and stays as it is. Ask your developer to check it.',
  newer:
    'A newer version of this plugin saved it. Ask your developer to update it.',
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Storyblok gives nothing, or an empty text, for a field that was never saved. */
export const isNothing = (content: unknown) =>
  content === undefined || content === null || content === ''

export const isId = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0

/** Only the copies that are there, and `undefined` when one isn't a text. */
export const readCopies = (
  value: Record<string, unknown>,
): Copies | undefined => {
  const copies: Copies = {}
  for (const name of COPIES) {
    const copy = value[name]
    if (copy === undefined) continue
    if (typeof copy !== 'string') return undefined
    copies[name] = copy
  }
  return copies
}

export const readItem = (value: unknown): SavedItem | undefined => {
  if (!isObject(value) || !isId(value.id)) return undefined
  const copies = readCopies(value)
  return copies && { id: value.id, ...copies }
}

/**
 * Each item once. None may be lost, so one that is wrong makes all of them
 * unreadable.
 */
export const readItems = (value: unknown): SavedItem[] | undefined => {
  if (!Array.isArray(value)) return undefined
  const read = value.map(readItem)
  if (!read.every((item) => item !== undefined)) return undefined
  return read.filter(
    ({ id }, index) => read.findIndex((one) => one.id === id) === index,
  )
}
