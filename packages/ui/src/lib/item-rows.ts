import type { Shown } from './catalogue'
import { FACTS, type ItemType } from './item-types'
import type { SavedItem } from './saved-items'

/** An item where the editor sees it. */
export type Row = {
  id: number
  saved: SavedItem
  /** `null` is missing in Centra. Without it, its data isn't here. */
  item: Shown | null | undefined
}

/** "Product 4100" */
const idText = (type: ItemType, id: number) => {
  const { one } = FACTS[type]
  return `${one.charAt(0).toUpperCase()}${one.slice(1)} ${id}`
}

/** For a screen reader and for the notice of an "Undo". */
export const labelOf = (type: ItemType, { id, saved, item }: Row) =>
  item?.label ?? saved.name ?? idText(type, id)

/** Until its data is here, what the story has of it: at least the ID. */
export const productOf = (type: ItemType, { id, saved, item }: Row) => {
  if (item) {
    const { name, detail, picture, price, notSoldIn } = item
    return { name, detail, picture, price, notSoldIn }
  }
  return {
    name: saved.name ?? idText(type, id),
    detail: saved.name && (saved.productNumber ?? idText(type, id)),
    mark: item === null ? ('missing' as const) : undefined,
  }
}
