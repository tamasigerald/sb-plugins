import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { announce } from 'ui/lib/announce'
import { toast } from 'ui/lib/toast'
import {
  countOf,
  isEmpty,
  isFull,
  type Limits,
  type Problem,
  problemsOf,
  UNSAVED,
} from './problems'
import { toSave } from './saved-texts'

export type Row = { id: number; text: string }

/** Where the focus has to go once the rows are on the screen. */
export type Caret = { id: number; at: number }

let lastId = 0
const newRow = (text = ''): Row => {
  lastId += 1
  return { id: lastId, text }
}

/** There is always a row to write in. */
const orEmpty = (rows: Row[]) => (rows.length > 0 ? rows : [newRow()])

/** A textarea gives every other line break as \n. */
const LINE_BREAK = /[\n\u2028\u2029]/

const textsOf = (rows: Row[]) => rows.map(({ text }) => text)

const isSame = (some: string[], others: string[]) =>
  JSON.stringify(toSave(some)) === JSON.stringify(toSave(others))

/** Each gives a promise of Storyblok's answer to that save. */
export type Saving = {
  onSave: (texts: string[]) => Promise<unknown>
  /** Saves an empty value while a row has an error. Without it, nothing is saved. */
  onErrors?: () => Promise<unknown>
}

/**
 * The rows on the screen. They have more than what is saved: an empty row, a
 * space that was just written at the end, or a list with errors. So they are
 * kept here, and what Storyblok sends replaces them only when its texts aren't
 * the ones that it already had.
 */
export const useRows = (
  saved: string[],
  limits: Limits,
  { onSave, onErrors }: Saving,
) => {
  const [rows, setRows] = useState(() =>
    orEmpty(saved.map((text) => newRow(text))),
  )
  /** Whether the rows have errors, and Storyblok something else. */
  const [isUnsaved, setIsUnsaved] = useState(false)
  const [caret, setCaret] = useState<Caret>()
  /** The row where Enter found no room for another one. */
  const [fullAt, setFullAt] = useState<number>()

  // An "Undo" can be pressed long after its notice was made.
  const latest = useRef(rows)
  const show = (next: Row[]) => {
    latest.current = next
    setRows(next)
  }

  /** An "Undo" is for the rows that it was made for, and not for later ones. */
  const generation = useRef(0)
  const forgetUndos = useCallback(() => {
    generation.current += 1
    toast.dismiss()
  }, [])
  // What the story has now may be something that this field can't show.
  useLayoutEffect(() => forgetUndos, [forgetUndos])

  /** What Storyblok has: the last texts that it sent, or that were saved. */
  const stored = useRef(saved)
  /** The newest save, until Storyblok answers it. */
  const unanswered = useRef<Promise<unknown>>(undefined)
  useLayoutEffect(() => {
    // Until then, what comes is older than the rows, and that save replaces it.
    if (unanswered.current) return
    if (isSame(saved, stored.current)) return
    stored.current = saved
    const next = orEmpty(saved.map((text) => newRow(text)))
    latest.current = next
    setRows(next)
    setIsUnsaved(false)
    forgetUndos()
  }, [saved, forgetUndos])

  const isWaiting = (current: Row[]) =>
    problemsOf(current, limits).size > 0 &&
    !isSame(textsOf(current), stored.current)

  /** `said` goes before what else a screen reader hears about the change. */
  const change = (next: Row[], said?: string) => {
    const before = latest.current
    const wasWaiting = isWaiting(before)
    show(next)
    setFullAt(undefined)

    const old = problemsOf(before, limits)
    const now = problemsOf(next, limits)
    const isNew = ([id, { kind }]: [number, Problem]) =>
      old.get(id)?.kind !== kind
    const problem = [...now].find(isNew)?.[1].text

    const texts = textsOf(next)
    if (!isSame(texts, textsOf(before))) {
      const answer = now.size > 0 ? onErrors?.() : onSave(texts)
      if (answer) {
        stored.current = now.size > 0 ? [] : texts
        unanswered.current = answer
        answer.then(() => {
          if (unanswered.current === answer) unanswered.current = undefined
        })
      }
    }

    const isNowWaiting = isWaiting(next)
    setIsUnsaved(isNowWaiting)
    const news = [
      said,
      problem,
      isNowWaiting && !wasWaiting && UNSAVED,
      wasWaiting && now.size === 0 && 'The errors are fixed',
    ].filter(Boolean)
    if (news.length > 0) announce(news.join('. '))
  }

  const focus = (row: Row | undefined, at = row?.text.length ?? 0) => {
    if (row) setCaret({ id: row.id, at })
  }

  /** Where there is no room for another row, an empty one is the place to write. */
  const insertAt = (index: number, from?: number) => {
    const { current } = latest
    const { maxRows = Number.POSITIVE_INFINITY } = limits
    if (current.length < maxRows) {
      const row = newRow()
      change(current.toSpliced(index, 0, row))
      focus(row)
    } else if (countOf(current) < maxRows) {
      focus(current.find(isEmpty))
    } else if (from !== undefined) {
      setFullAt(from)
      announce(isFull(maxRows).text)
    }
  }

  const indexOf = (id?: number) =>
    latest.current.findIndex((row) => row.id === id)

  const problems = problemsOf(rows, limits)
  if (fullAt !== undefined && limits.maxRows && !problems.has(fullAt)) {
    problems.set(fullAt, isFull(limits.maxRows))
  }

  return {
    rows,
    problems,
    isUnsaved,
    caret,

    /**
     * What is in the row now. Each line that was pasted into it becomes a row.
     * `after` is how much text there is after the caret.
     */
    write: (id: number, value: string, after: number) => {
      const lines = value.split(LINE_BREAK)
      if (lines.length === 1) {
        change(
          latest.current.map((row) =>
            row.id === id ? { id, text: value } : row,
          ),
        )
        return
      }
      const [first = '', ...others] = lines
        .map((line) => line.trim())
        .filter((line) => line !== '')
      const written = [{ id, text: first }, ...others.map(newRow)]
      change(latest.current.toSpliced(indexOf(id), 1, ...written))
      const last = written.at(-1)
      focus(last, Math.max(0, (last?.text.length ?? 0) - after))
    },

    addBelow: (id: number) => insertAt(indexOf(id) + 1, id),

    addAtEnd: () => {
      const last = latest.current.at(-1)
      if (last && isEmpty(last)) focus(last)
      else insertAt(latest.current.length)
    },

    /** An empty row, with Backspace. The one that stays gets the focus. */
    removeEmpty: (id: number) => {
      const index = indexOf(id)
      const above = latest.current[index - 1]
      const next = latest.current.toSpliced(index, 1)
      if (next.length === 0) return
      change(next)
      if (above) focus(above)
      else focus(next[0], 0)
    },

    /**
     * With its button. Gives how to undo it, unless the row was empty. That
     * does nothing, and says nothing, when the rows are others by then.
     */
    remove: (id: number, isKeyboard: boolean) => {
      const index = indexOf(id)
      const row = latest.current[index]
      if (!row) return undefined
      const above = latest.current[index - 1]?.id
      const below = latest.current[index + 1]?.id
      const next = orEmpty(latest.current.toSpliced(index, 1))
      change(next)
      // The list gives the focus to the handle that takes its place, and an only
      // row has none that works. A finger would open the keyboard for nothing.
      const [only, ...others] = next
      if (only && others.length === 0 && (isKeyboard || isEmpty(only))) {
        focus(only)
      }
      if (isEmpty(row)) return undefined
      const made = generation.current
      return (said: string) => {
        if (made !== generation.current) return
        const { current } = latest
        const isOnlyEmpty = current.length === 1 && current.every(isEmpty)
        // Next to the row that it was next to, which may have moved since then.
        const [under, over] = [indexOf(below), indexOf(above)]
        const at = under >= 0 ? under : over >= 0 ? over + 1 : index
        change(isOnlyEmpty ? [row] : current.toSpliced(at, 0, row), said)
      }
    },

    reorder: (ids: number[]) =>
      change(
        ids.flatMap((id) => latest.current.find((row) => row.id === id) ?? []),
      ),

    leave: () => setFullAt(undefined),
  }
}
