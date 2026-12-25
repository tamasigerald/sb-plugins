import { type ItemType, TYPES } from 'ui/lib/item-types'
import {
  isNothing,
  isObject,
  readItems,
  type SavedItem,
  type SavedProblem,
  type Selection,
} from 'ui/lib/saved-items'

/** What a story saves. ADR 3 explains it: IDs, and copies only on request. */
export type SavedSelection = {
  format: 1
  type: ItemType
  items: SavedItem[]
}

export const FORMAT = 1

/** Reads what the story has, and changes nothing there. */
export const readSelection = (content: unknown): Selection | SavedProblem => {
  if (isNothing(content)) return { items: [] }
  if (!isObject(content)) return 'unreadable'
  const { format } = content
  if (typeof format === 'number' && format > FORMAT) return 'newer'
  const type = TYPES.find((one) => one === content.type)
  const items = readItems(content.items)
  if (format !== FORMAT || !type || !items) return 'unreadable'
  return { type, items }
}
