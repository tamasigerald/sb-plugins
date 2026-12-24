import { COPIES, type Copies, type ItemType, TYPES } from './types'

/** What a story saves. ADR 3 explains it: IDs, and copies only on request. */
export type SavedSelection = {
  format: 1
  type: ItemType
  items: SavedItem[]
}
export type SavedItem = { id: number } & Copies

/** What the plugin works with. Without a type, nothing was ever picked. */
export type Selection = { type?: ItemType; items: SavedItem[] }

export const FORMAT = 1

/** Why saved data can't be used: it isn't ours, or a newer version wrote it. */
export type SavedProblem = 'unreadable' | 'newer'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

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

/** Storyblok gives nothing, or an empty text, for a field that was never saved. */
const isNothing = (content: unknown) =>
  content === undefined || content === null || content === ''

/** Reads what the story has, and changes nothing there. */
export const readSelection = (content: unknown): Selection | SavedProblem => {
  if (isNothing(content)) return { items: [] }
  if (!isObject(content)) return 'unreadable'
  const { format, items } = content
  if (typeof format === 'number' && format > FORMAT) return 'newer'
  const type = TYPES.find((one) => one === content.type)
  if (format !== FORMAT || !type || !Array.isArray(items)) return 'unreadable'
  const read = items.map(readItem)
  // None may be lost, so one that is wrong makes all of them unreadable.
  if (!read.every((item) => item !== undefined)) return 'unreadable'
  return {
    type,
    items: read.filter(
      ({ id }, index) => read.findIndex((one) => one.id === id) === index,
    ),
  }
}
