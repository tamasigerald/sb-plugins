import { beforeOf, useSavedContent, withId } from 'ui/hooks/use-saved-content'
import { FIELD_NOTICE } from 'ui/lib/toast'
import {
  FORMAT,
  isId,
  readItem,
  readSelection,
  type SavedItem,
  type SavedProblem,
  type SavedSelection,
  type Selection,
} from './saved-selection'

type Removed = {
  item: SavedItem
  /** Its name, for the notice and for a screen reader. */
  name: string
  /** The IDs that were before it, which say its place when others move or go. */
  before: number[]
}

const readRemoved = (value: unknown): Removed | undefined => {
  const { item, name, before } = Object(value)
  const read = readItem(item)
  const isRight =
    typeof name === 'string' && Array.isArray(before) && before.every(isId)
  return read && isRight ? { item: read, name, before } : undefined
}

const noticeOf = ({ item, name }: Removed) => ({
  id: item.id,
  text: `${name} removed`,
  undone: `${name} is back`,
  classNames: FIELD_NOTICE,
})

const placeOf = ({ item, before }: Removed) => ({ id: item.id, before })
const idsOf = (items: SavedItem[]) => items.map(({ id }) => id)

/** Nothing can be changed in what can't be read, or before a type is chosen. */
const changeable = (now: Selection | SavedProblem) => {
  if (typeof now !== 'object') return undefined
  const { type, items } = now
  return type && { type, items }
}

const putBack = (saved: Selection | SavedProblem, one: Removed) => {
  const now = changeable(saved)
  if (!now) return undefined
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
  setContent: (content: SavedSelection) => Promise<unknown>
  /** The same items with the copies of now, for the option `save`. */
  withCopies: (selection: Required<Selection>) => SavedItem[]
}

/** The selection of the story, and each change to it. */
export const useSelection = ({
  content,
  language,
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
    noticeOf,
    putBack,
  })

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
        story.removed().map(placeOf),
      )
      story.remove(
        { ...now, items: now.items.filter((other) => other !== item) },
        { item, name, before },
      )
    },
  }
}
