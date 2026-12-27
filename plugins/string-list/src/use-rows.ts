import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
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
import { type SavedList, toSave } from './saved-texts'
import { linesOf } from './text-element'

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

/** The empty row that is there when nothing else is gives its place to it. */
const putBack = (rows: Row[], at: number, row: Row) =>
  rows.length === 1 && rows.every(isEmpty) ? [row] : rows.toSpliced(at, 0, row)

const textsOf = (rows: Row[]) => rows.map(({ text }) => text)

/** A list with errors that was kept is shown again, to be fixed. */
const rowsOf = ({ texts, unsaved }: SavedList) =>
  orEmpty([...texts, ...unsaved].map((text) => newRow(text)))

const isSame = (some: SavedList, others: SavedList) =>
  JSON.stringify(toSave(some)) === JSON.stringify(toSave(others))

const isSaved = (rows: Row[], stored: SavedList) =>
  isSame({ texts: textsOf(rows), unsaved: [] }, stored)

export type RowsProps = {
  /** What the story has. */
  saved: SavedList
  limits: Limits
  /** Whether rows with errors are kept in the story, next to no texts. */
  blockSaving: boolean
  /** Why an option is wrong, to be said together with what isn't saved. */
  wrongOption?: string
  /** Its promise is Storyblok's answer to that save. */
  onSave: (list: SavedList) => Promise<unknown>
}

/**
 * The rows on the screen. They have more than what is saved: an empty row, a
 * space that was just written at the end, or a list with errors. So they are
 * kept here, and what Storyblok sends replaces them only when it isn't what it
 * already had.
 */
export const useRows = ({
  saved,
  limits,
  blockSaving,
  wrongOption,
  onSave,
}: RowsProps) => {
  const [list, setList] = useState(() => ({
    rows: rowsOf(saved),
    /** What Storyblok has: the last that it sent, or that was saved. */
    stored: saved,
  }))
  const { rows } = list
  const [caret, setCaret] = useState<Caret>()
  /** The row where Enter found no room for another one. */
  const [fullAt, setFullAt] = useState<number>()

  // An "Undo" can be pressed long after its notice was made.
  const latest = useRef(list)
  const show = useCallback((next: typeof list) => {
    latest.current = next
    setList(next)
  }, [])

  /** An "Undo" is for the rows that it was made for, and not for later ones. */
  const generation = useRef(0)
  const forgetUndos = useCallback(() => {
    generation.current += 1
    toast.dismiss()
  }, [])
  // What the story has now may be something that this field can't show.
  useLayoutEffect(() => forgetUndos, [forgetUndos])

  /** The newest save, until Storyblok answers it. */
  const unanswered = useRef<Promise<unknown>>(undefined)
  useLayoutEffect(() => {
    // Until then, what comes is older than the rows, and that save replaces it.
    if (unanswered.current) return
    if (isSame(saved, latest.current.stored)) return
    show({ rows: rowsOf(saved), stored: saved })
    forgetUndos()
  }, [saved, show, forgetUndos])

  /** Why Storyblok has something else: errors, or a limit that has changed. */
  const unsavedOf = (current: typeof list) => {
    if (isSaved(current.rows, current.stored)) return undefined
    return problemsOf(current.rows, limits).size > 0 ? 'errors' : 'allowed'
  }
  const unsaved = unsavedOf(list)
  /** What the effect below last saw. Nothing, when the field opens. */
  const seen = useRef<Pick<RowsProps, 'wrongOption'> & { unsaved?: string }>(
    undefined,
  )
  useEffect(() => {
    const before = seen.current
    seen.current = { wrongOption, unsaved }
    // In one text, because a second one would replace the first.
    const news = [
      wrongOption !== before?.wrongOption && wrongOption,
      !before && unsaved === 'errors' && UNSAVED,
      unsaved === 'allowed' &&
        before?.unsaved !== 'allowed' &&
        'These texts aren’t saved',
    ].filter(Boolean)
    if (news.length > 0) announce(news.join(' '))
  }, [wrongOption, unsaved])

  const save = (next: SavedList) => {
    const answer = onSave(next)
    unanswered.current = answer
    answer.then(() => {
      if (unanswered.current === answer) unanswered.current = undefined
    })
    return next
  }

  /**
   * The typing in one row, until the editor leaves it or changes something else.
   * `start` is what the story had before.
   */
  const edit = useRef<{ id: number; start: SavedList }>(undefined)
  /** What the story had before a text was dragged out, if that was just now. */
  const dragged = useRef<SavedList>(undefined)

  /**
   * `said` goes before what else a screen reader hears about the change, and
   * `typedIn` is the row that was written in, and `inputType` is the browser's
   * name for how.
   */
  const change = (
    next: Row[],
    {
      said,
      typedIn,
      inputType,
    }: { said?: string; typedIn?: number; inputType?: string } = {},
  ) => {
    const before = latest.current
    setFullAt(undefined)
    if (typedIn === undefined) edit.current = undefined
    else if (edit.current?.id !== typedIn) {
      // A drag to another row is one edit, which began in the row that it left.
      const from = inputType === 'insertFromDrop' ? dragged.current : undefined
      edit.current = { id: typedIn, start: from ?? before.stored }
    }
    dragged.current = inputType === 'deleteByDrag' ? before.stored : undefined

    const old = problemsOf(before.rows, limits)
    const now = problemsOf(next, limits)
    const isNew = ([id, { kind }]: [number, Problem]) =>
      old.get(id)?.kind !== kind
    const problem = [...now].find(isNew)?.[1].text

    const texts = textsOf(next)
    const isChanged = !isSame(
      { texts, unsaved: [] },
      { texts: textsOf(before.rows), unsaved: [] },
    )
    let { stored } = before
    const start = edit.current?.start
    const canGoBack = start && problemsOf(rowsOf(start), limits).size === 0
    if (isChanged && now.size === 0) {
      stored = save({ texts, unsaved: [] })
      // The first list without errors is the one to go back to.
      if (edit.current && !canGoBack) edit.current.start = stored
    } else if (isChanged && blockSaving) {
      stored = save({ texts: [], unsaved: texts })
    } else if (isChanged && canGoBack && !isSame(start, stored)) {
      // Each key was saved until now, so the story has a text cut in the middle.
      stored = save(start)
    }
    const after = { rows: next, stored }
    show(after)

    const wasWaiting = unsavedOf(before) === 'errors'
    const isNowWaiting = unsavedOf(after) === 'errors'
    const news = [
      said,
      problem,
      isNowWaiting && !wasWaiting && UNSAVED,
      wasWaiting && now.size === 0 && 'The errors are fixed',
    ].filter(Boolean)
    if (news.length > 0) announce(news.join('. '))
  }
  /** For an "Undo": the options may have changed since its notice was made. */
  const latestChange = useRef(change)
  useLayoutEffect(() => {
    latestChange.current = change
  })

  const focus = (row: Row | undefined, at = row?.text.length ?? 0) => {
    if (row) setCaret({ id: row.id, at })
  }

  /** Where there is no room for another row, an empty one is the place to write. */
  const insertAt = (index: number, from?: number) => {
    const { rows: current } = latest.current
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
    latest.current.rows.findIndex((row) => row.id === id)

  const problems = problemsOf(rows, limits)
  if (fullAt !== undefined && limits.maxRows && !problems.has(fullAt)) {
    problems.set(fullAt, isFull(limits.maxRows))
  }

  return {
    rows,
    problems,
    unsaved,
    caret,

    /** What a changed limit allows now. The button for it goes away with this. */
    save: (isKeyboard: boolean) => {
      const { rows } = latest.current
      const stored = save({ texts: textsOf(rows), unsaved: [] })
      show({ rows, stored })
      edit.current = undefined
      if (isKeyboard) focus(rows.at(-1))
      announce('The list is saved')
    },

    /**
     * What is in the row now. Each line that was pasted into it becomes a row.
     * `after` is how much text there is after the caret. When there are new rows,
     * it gives how many more texts there are and how to undo it. As with a
     * removal, that does nothing when the rows are others by then.
     */
    write: (id: number, value: string, after: number, inputType?: string) => {
      const lines = linesOf(value)
      if (lines.length === 1) {
        change(
          latest.current.rows.map((row) =>
            row.id === id ? { id, text: value } : row,
          ),
          { typedIn: id, inputType },
        )
        return undefined
      }
      const [first = '', ...others] = lines
        .map((line) => line.trim())
        .filter((line) => line !== '')
      const { rows: current } = latest.current
      const index = indexOf(id)
      const row = current[index]
      const made = others.map((line) => newRow(line))
      const written = [{ id, text: first }, ...made]
      const next = current.toSpliced(index, 1, ...written)
      change(next, { typedIn: id })
      const last = written.at(-1)
      focus(last, Math.max(0, (last?.text.length ?? 0) - after))
      if (!row || made.length === 0) return undefined

      const madeIn = generation.current
      const isMade = ({ id }: Row) => made.some((row) => row.id === id)
      return {
        added: countOf(next) - countOf(current),
        /** Gives how to take the focus to the text that was pasted into. */
        undo: (said: string) => {
          if (madeIn !== generation.current) return undefined
          const { rows: current } = latest.current
          const others = current.filter((other) => !isMade(other))
          const place = current.findIndex(isMade)
          let before = orEmpty(others)
          if (indexOf(id) >= 0) {
            before = others.map((other) => (other.id === id ? row : other))
          } else if (!isEmpty(row)) {
            // Its row was removed since, and the lines have the rest of its text.
            before = putBack(before, place >= 0 ? place : index, row)
          }
          latestChange.current(before, { said })
          return () =>
            focus(before.find((other) => other.id === id) ?? before[0])
        },
      }
    },

    addBelow: (id: number) => insertAt(indexOf(id) + 1, id),

    addAtEnd: () => {
      const last = latest.current.rows.at(-1)
      if (last && isEmpty(last)) focus(last)
      else insertAt(latest.current.rows.length)
    },

    /** An empty row, with Backspace. The one that stays gets the focus. */
    removeEmpty: (id: number) => {
      const index = indexOf(id)
      const above = latest.current.rows[index - 1]
      const next = latest.current.rows.toSpliced(index, 1)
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
      const { rows: current } = latest.current
      const row = current[index]
      if (!row) return undefined
      const above = current[index - 1]?.id
      const below = current[index + 1]?.id
      const next = orEmpty(current.toSpliced(index, 1))
      change(next)
      // The list gives the focus to the handle that takes its place, and an only
      // row has none that works. A finger would open the keyboard for nothing.
      const [only, ...others] = next
      if (only && others.length === 0 && (isKeyboard || isEmpty(only))) {
        focus(only)
      }
      if (isEmpty(row)) return undefined
      const madeIn = generation.current
      return (said: string) => {
        if (madeIn !== generation.current) return
        // The "Undo" of a paste has already given it back.
        if (indexOf(id) >= 0) return
        const { rows: current } = latest.current
        // Next to the row that it was next to, which may have moved since then.
        const [under, over] = [indexOf(below), indexOf(above)]
        const at = under >= 0 ? under : over >= 0 ? over + 1 : index
        latestChange.current(putBack(current, at, row), { said })
      }
    },

    reorder: (ids: number[]) =>
      change(
        ids.flatMap(
          (id) => latest.current.rows.find((row) => row.id === id) ?? [],
        ),
      ),

    /** The browser's own undo writes in another row before it leaves this one. */
    leave: (id: number) => {
      setFullAt(undefined)
      if (edit.current?.id === id) edit.current = undefined
    },
  }
}
