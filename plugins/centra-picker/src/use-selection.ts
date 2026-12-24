import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { announce } from 'ui/lib/announce'
import { leave, leftByPrevious } from 'ui/lib/previous-page'
import { FIELD_NOTICE, toast } from 'ui/lib/toast'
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

/** How long an "Undo" is offered, also when the modal opens meanwhile. */
const UNDO_TIME = 6000

const PREVIOUS = 'undo'

type Removed = {
  item: SavedItem
  /** Its name, for the notice and for a screen reader. */
  name: string
  /** The IDs that were before it, which say its place when others move or go. */
  before: number[]
  until: number
}

const isSame = (some: unknown, others: unknown) =>
  JSON.stringify(some) === JSON.stringify(others)

const readRemoved = (value: unknown): Removed | undefined => {
  const { item, name, before, until } = Object(value)
  const read = readItem(item)
  const left = until - Date.now()
  const isRight =
    left > 0 &&
    left <= UNDO_TIME &&
    typeof name === 'string' &&
    Array.isArray(before) &&
    before.every(isId)
  return read && isRight ? { item: read, name, before, until } : undefined
}

/** What the page before removed, while the story still has what that left. */
const removedByPrevious = (saved: Selection | SavedProblem): Removed[] => {
  const { after, removed } = Object(leftByPrevious(PREVIOUS))
  if (!Array.isArray(removed) || !isSame(after, saved)) return []
  return removed.flatMap((one) => readRemoved(one) ?? [])
}

type Place = { id: number; before: number[] }

/** The IDs with one that was removed, after the nearest that was before it. */
const withId = (ids: number[], { id, before }: Place) => {
  if (ids.includes(id)) return ids
  const nearest = before.findLast((one) => ids.includes(one))
  const index = nearest === undefined ? 0 : ids.indexOf(nearest) + 1
  return ids.toSpliced(index, 0, id)
}

const placeOf = ({ item, before }: Removed): Place => ({ id: item.id, before })
const idsOf = (items: SavedItem[]) => items.map(({ id }) => id)

type Props = {
  /** What the story has. */
  content: unknown
  /** Each language of a story can have its own selection. */
  language: string
  setContent: (content: SavedSelection) => Promise<unknown>
  /** The same items with the copies of now, for the option `save`. */
  withCopies: (selection: Required<Selection>) => SavedItem[]
}

/**
 * The selection of the story, and each change to it. It is kept here, because
 * Storyblok takes a moment to give back what was saved. ADR 8 says how an "Undo"
 * goes on in the page that takes the place of this one.
 */
export const useSelection = ({
  content,
  language,
  setContent,
  withCopies,
}: Props) => {
  const stored = useMemo(() => readSelection(content), [content])
  const [saved, setSaved] = useState(stored)
  const latest = useRef(saved)
  const [before] = useState(() => removedByPrevious(stored))
  const removed = useRef(before)
  /** Whether a notice has been here, which needs its own place in the field. */
  const [hasNotices, setHasNotices] = useState(before.length > 0)
  /** The newest save, until Storyblok answers it. */
  const unanswered = useRef<Promise<unknown>>(undefined)
  const shownLanguage = useRef(language)

  const show = useCallback((next: Selection | SavedProblem) => {
    latest.current = next
    setSaved(next)
  }, [])
  const leaveRemoved = useCallback(
    () => leave(PREVIOUS, { after: latest.current, removed: removed.current }),
    [],
  )

  useLayoutEffect(() => {
    const isOtherLanguage = shownLanguage.current !== language
    shownLanguage.current = language
    if (isOtherLanguage) unanswered.current = undefined
    // Until then, what comes is older than what is here, and is replaced.
    if (unanswered.current) return
    if (!isOtherLanguage && isSame(stored, latest.current)) return
    show(stored)
    // An "Undo" is for the selection that it was made for.
    for (const { item } of removed.current) toast.dismiss(item.id)
    removed.current = []
    leaveRemoved()
  }, [stored, language, show, leaveRemoved])

  /** An "Undo" can be pressed long after its notice was made. */
  const latestCopies = useRef(withCopies)
  useLayoutEffect(() => {
    latestCopies.current = withCopies
  })

  const save = (next: Required<Selection>) => {
    const selection = { ...next, items: latestCopies.current(next) }
    show(selection)
    leaveRemoved()
    const answer = setContent({ format: FORMAT, ...selection })
    unanswered.current = answer
    const forget = () => {
      if (unanswered.current === answer) unanswered.current = undefined
    }
    answer.then(forget, forget)
  }

  /** Nothing can be changed in what can't be read, or before a type is chosen. */
  const current = () => {
    if (typeof latest.current !== 'object') return undefined
    const { type, items } = latest.current
    return type && { type, items }
  }

  const undo = (one: Removed) => {
    const now = current()
    if (!now || !removed.current.includes(one)) return
    removed.current = removed.current.filter((other) => other !== one)
    const ids = withId(idsOf(now.items), placeOf(one))
    const all = [...now.items, one.item]
    save({
      type: now.type,
      items: ids.flatMap((id) => all.find((item) => item.id === id) ?? []),
    })
    announce(`${one.name} is back`)
  }
  const offerUndo = (one: Removed) =>
    toast(`${one.name} removed`, {
      id: one.item.id,
      duration: one.until - Date.now(),
      classNames: FIELD_NOTICE,
      action: { label: 'Undo', onClick: () => undo(one) },
    })
  const offerAgain = useRef(offerUndo)
  useEffect(() => {
    for (const one of removed.current) offerAgain.current(one)
  }, [])

  return {
    saved,
    hasNotices,
    /** The IDs are all of the selection, the missing ones too. */
    reorder: (ids: number[]) => {
      const now = current()
      if (!now) return
      save({
        type: now.type,
        items: ids.flatMap(
          (id) => now.items.find((one) => one.id === id) ?? [],
        ),
      })
    },
    remove: (id: number, name: string) => {
      const now = current()
      const item = now?.items.find((one) => one.id === id)
      if (!now || !item) return
      const others = removed.current.filter((one) => one.item.id !== id)
      // With what was removed earlier and can still come back.
      const all = others.map(placeOf).reduce(withId, idsOf(now.items))
      const before = all.slice(0, all.indexOf(id))
      const one = { item, name, before, until: Date.now() + UNDO_TIME }
      removed.current = [...others, one]
      setHasNotices(true)
      save({ ...now, items: now.items.filter((other) => other !== item) })
      offerUndo(one)
    },
  }
}
