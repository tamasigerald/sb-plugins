import { beforeOf, useSavedContent, withId } from 'ui/hooks/use-saved-content'
import { countText, type ItemType, isType } from 'ui/lib/item-types'
import { leavePlace } from 'ui/lib/previous-page'
import {
  isId,
  readItem,
  type SavedItem,
  type SavedProblem,
  type Selection,
} from 'ui/lib/saved-items'
import { FIELD_NOTICE } from 'ui/lib/toast'
import { FORMAT, readSelection, type SavedSelection } from './saved-selection'

/** An item that was removed. */
type RemovedItem = {
  item: SavedItem
  type: ItemType
  /** Its name, for the notice and for a screen reader. */
  name: string
  /** The IDs that were before it, which say its place when others move or go. */
  before: number[]
}
/** All that was picked before another type was. */
type RemovedSelection = { selection: Required<Selection> }
type Removed = RemovedItem | RemovedSelection

const readRemoved = (value: unknown): Removed | undefined => {
  const { item, type, name, before, selection } = Object(value)
  if (selection !== undefined) {
    const read = changeable(readSelection({ ...selection, format: FORMAT }))
    return read && { selection: read }
  }
  const read = readItem(item)
  const isRight =
    isType(type) &&
    typeof name === 'string' &&
    Array.isArray(before) &&
    before.every(isId)
  return read && isRight ? { item: read, type, name, before } : undefined
}

const noticeOf = (one: Removed) => {
  if ('item' in one) {
    return {
      id: `${one.type}/${one.item.id}`,
      text: `${one.name} removed`,
      undone: `${one.name} is back`,
    }
  }
  const { type, items } = one.selection
  const count = countText(items.length, type)
  return {
    // Only the latest change of type can be undone.
    id: 'type',
    text: `${count} removed. A selection has one type.`,
    undone: `${count} ${items.length === 1 ? 'is' : 'are'} back`,
  }
}

const placeOf = ({ item, before }: RemovedItem) => ({ id: item.id, before })
const idsOf = (items: SavedItem[]) => items.map(({ id }) => id)

/** Nothing can be changed in what can't be read, or before a type is chosen. */
const changeable = (now: Selection | SavedProblem) => {
  if (typeof now !== 'object') return undefined
  const { type, items } = now
  return type && { type, items }
}

/** An item has no place to go back to in a selection of another type. */
const putBack = (saved: Selection | SavedProblem, one: Removed) => {
  const now = changeable(saved)
  if (!now) return undefined
  if ('selection' in one) {
    const { type, items } = one.selection
    const ids = idsOf(items)
    const added = now.items.filter(
      ({ id }) => now.type === type && !ids.includes(id),
    )
    return { type, items: [...items, ...added] }
  }
  if (now.type !== one.type) return undefined
  const all = [...now.items, one.item]
  return {
    type: now.type,
    items: withId(idsOf(now.items), placeOf(one)).flatMap(
      (id) => all.find((item) => item.id === id) ?? [],
    ),
  }
}

type Props = {
  /** What the story has. */
  content: unknown
  /** Each language of a story can have its own selection. */
  language: string
  /** Whether its notices are in the modal, and not in the place that the field has. */
  isInModal: boolean
  setContent: (content: SavedSelection) => Promise<unknown>
  /** The same items with the copies of now, for the option `save`. */
  withCopies: (selection: Required<Selection>) => SavedItem[]
}

/** The selection of the story, and each change to it. */
export const useSelection = ({
  content,
  language,
  isInModal,
  setContent,
  withCopies,
}: Props) => {
  const story = useSavedContent({
    content,
    read: readSelection,
    language,
    setContent: (next: Required<Selection>) =>
      setContent({ format: FORMAT, ...next }),
    beforeSave: (next) => ({ ...next, items: withCopies(next) }),
    readRemoved,
    noticeOf: (one: Removed) => ({
      ...noticeOf(one),
      classNames: isInModal ? undefined : FIELD_NOTICE,
    }),
    putBack,
  })

  const remove = (next: Required<Selection>, what: Removed) => {
    story.remove(next, what)
    // "×" closes the modal without telling the plugin, however long ago it opened.
    if (isInModal) leavePlace('modal')
  }

  return {
    saved: story.saved,
    hasNotices: story.hasNotices,
    /** The IDs are all of the selection, the missing ones too. */
    reorder: (ids: number[]) => {
      const now = changeable(story.latest())
      if (!now) return
      story.save({
        type: now.type,
        items: ids.flatMap(
          (id) => now.items.find((one) => one.id === id) ?? [],
        ),
      })
    },
    remove: (id: number, name: string) => {
      const now = changeable(story.latest())
      const item = now?.items.find((one) => one.id === id)
      if (!now || !item) return
      const before = beforeOf(
        id,
        idsOf(now.items),
        story.removed().flatMap((one) => ('item' in one ? placeOf(one) : [])),
      )
      remove(
        { ...now, items: now.items.filter((other) => other !== item) },
        { item, type: now.type, name, before },
      )
    },
    /** The same items with the copies of now. Gives what is then saved. */
    writeCopies: () => {
      const now = changeable(story.latest())
      if (now) story.save(now)
      return story.latest()
    },
    /** What the story has by now, when it can be changed. */
    latest: () => changeable(story.latest()),
    /** At the end. One of another type takes the place of all that was picked. */
    add: (type: ItemType, id: number) => {
      const now = story.latest()
      if (typeof now !== 'object') return
      const { items } = now
      if (now.type && now.type !== type && items.length > 0) {
        remove(
          { type, items: [{ id }] },
          { selection: { type: now.type, items } },
        )
        return
      }
      if (items.some((one) => one.id === id)) return
      story.forget(
        (one) => 'item' in one && one.type === type && one.item.id === id,
      )
      story.save({ type, items: [...items, { id }] })
    },
    /** Empties the selection. Before anything is picked there is nothing to change. */
    changeType: (type: ItemType) => {
      const now = changeable(story.latest())
      if (!now || now.type === type || now.items.length === 0) return
      remove({ type, items: [] }, { selection: now })
    },
  }
}
