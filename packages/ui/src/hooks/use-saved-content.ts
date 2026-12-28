import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { announce } from '#lib/announce'
import { leave, leftByPrevious } from '#lib/previous-page'
import { type FIELD_NOTICE, toast } from '#lib/toast'

/** How long an "Undo" is offered, also when the modal opens or closes meanwhile. */
const UNDO_TIME = 6000

const PREVIOUS = 'undo'

const isSame = (some: unknown, others: unknown) =>
  JSON.stringify(some) === JSON.stringify(others)

/** Where an ID was in a list. */
export type Place = {
  id: number
  /** The IDs that were before it, which say its place when others move or go. */
  before: number[]
}

/** The IDs with one that was removed, after the nearest that was before it. */
export const withId = (ids: number[], { id, before }: Place) => {
  if (ids.includes(id)) return ids
  const nearest = before.findLast((one) => ids.includes(one))
  const index = nearest === undefined ? 0 : ids.indexOf(nearest) + 1
  return ids.toSpliced(index, 0, id)
}

/** What is before an ID, with what was removed earlier and can still come back. */
export const beforeOf = (id: number, ids: number[], removed: Place[]) => {
  const all = removed.reduce(withId, ids)
  return all.slice(0, all.indexOf(id))
}

type Notice = {
  /** The same thing is only offered once. */
  id: number | string
  text: string
  /** What a screen reader says after the undo. */
  undone: string
  /** Such as `FIELD_NOTICE`. */
  classNames?: Partial<typeof FIELD_NOTICE>
}

type Options<Content, Change extends Content, Removed extends object> = {
  /** What the story has. */
  content: unknown
  /** Checks it. Give the same function in each render. */
  read: (content: unknown) => Content
  /** Of the story, when each language of it can have its own content. */
  language?: string
  setContent: (next: Change) => Promise<unknown>
  /** Completes each change before it is shown and saved, an undo too. */
  beforeSave?: (next: Change) => Change
  /** Checks what the page before removed. Any plugin can write there. */
  readRemoved: (value: unknown) => Removed | undefined
  /** It gets the content of now, which has it again for `undone`. */
  noticeOf: (one: Removed, now: Content) => Notice
  /**
   * The content with what was removed, or nothing when it has no place there. Its
   * "Undo" then goes away. It also gets all that can still come back.
   */
  putBack: (
    now: Content,
    one: Removed,
    removed: readonly Removed[],
  ) => Change | undefined
  /**
   * For a content that has more here than in the story: only what the story has.
   * `setContent` still gets all of it.
   */
  toStory?: (content: Content) => unknown
  /**
   * Gives what comes from the story what was known here and the story doesn't
   * have: by the page before, where any plugin can write, or by this one when
   * the story changes from outside.
   */
  resume?: (content: Content, before: unknown) => Content
}

type Offered<Removed> = Removed & { until: number }

/** The first content, and what the page before removed if this is what that left. */
const startOf = <Content, Removed extends object>(
  stored: Content,
  {
    readRemoved,
    resume,
  }: Pick<Options<Content, Content, Removed>, 'readRemoved' | 'resume'>,
): { content: Content; removed: Offered<Removed>[] } => {
  const { after, removed } = Object(leftByPrevious(PREVIOUS))
  const content = resume ? resume(stored, after) : stored
  if (!Array.isArray(removed) || !isSame(after, content))
    return { content, removed: [] }
  return {
    content,
    removed: removed.flatMap((value) => {
      const { until } = Object(value)
      const left = until - Date.now()
      const one = left > 0 && left <= UNDO_TIME ? readRemoved(value) : undefined
      return one ? { ...one, until } : []
    }),
  }
}

/**
 * The content of the story, each change to it, and the "Undo" of a removal. It is
 * kept here, because Storyblok takes a moment to give back what was saved. ADR 8
 * says how an "Undo" goes on in the page that takes the place of this one, so
 * what is removed has to be data that JSON can keep.
 */
export const useSavedContent = <
  Content,
  Change extends Content,
  Removed extends object,
>(
  options: Options<Content, Change, Removed>,
) => {
  const { content, read, language } = options
  const stored = useMemo(() => read(content), [read, content])
  const [start] = useState(() => startOf(stored, options))
  const [saved, setSaved] = useState(start.content)
  const latest = useRef(saved)
  const removed = useRef(start.removed)
  /** Whether a notice has been here, which needs its own place in a field. */
  const [hasNotices, setHasNotices] = useState(start.removed.length > 0)
  /** The newest save, until Storyblok answers it. */
  const unanswered = useRef<Promise<unknown>>(undefined)
  const shownLanguage = useRef(language)

  /** An "Undo" can be pressed long after its notice was made. */
  const latestOptions = useRef(options)
  useLayoutEffect(() => {
    latestOptions.current = options
  })

  const show = useCallback((next: Content) => {
    latest.current = next
    setSaved(next)
  }, [])
  const leaveRemoved = useCallback(
    () => leave(PREVIOUS, { after: latest.current, removed: removed.current }),
    [],
  )
  const forget = useCallback((isGone: (one: Removed) => boolean) => {
    for (const one of removed.current.filter(isGone)) {
      toast.dismiss(latestOptions.current.noticeOf(one, latest.current).id)
    }
    removed.current = removed.current.filter((one) => !isGone(one))
  }, [])

  useLayoutEffect(() => {
    const isOtherLanguage = shownLanguage.current !== language
    shownLanguage.current = language
    if (isOtherLanguage) unanswered.current = undefined
    // Until then, what comes is older than what is here, and is replaced.
    if (unanswered.current) return
    const { toStory = (one: Content) => one, resume } = latestOptions.current
    const isKnown = isSame(toStory(stored), toStory(latest.current))
    if (!isOtherLanguage && isKnown) return
    show(resume ? resume(stored, latest.current) : stored)
    // An "Undo" is for the content that it was made for.
    forget(() => true)
    leaveRemoved()
  }, [stored, language, show, forget, leaveRemoved])

  const saveAsIs = (next: Change) => {
    const { setContent, putBack } = latestOptions.current
    show(next)
    // An "Undo" that could only do nothing isn't offered.
    forget((one) => putBack(next, one, removed.current) === undefined)
    leaveRemoved()
    const answer = setContent(next)
    unanswered.current = answer
    const settle = () => {
      if (unanswered.current === answer) unanswered.current = undefined
    }
    answer.then(settle, settle)
    return next
  }
  const save = (change: Change) => {
    const { beforeSave } = latestOptions.current
    saveAsIs(beforeSave ? beforeSave(change) : change)
  }

  const undo = (one: Offered<Removed>) => {
    if (!removed.current.includes(one)) return
    const { putBack, noticeOf } = latestOptions.current
    const next = putBack(latest.current, one, removed.current)
    if (next === undefined) return
    removed.current = removed.current.filter((other) => other !== one)
    save(next)
    announce(noticeOf(one, latest.current).undone)
  }
  const offerUndo = (one: Offered<Removed>) => {
    const { id, text, classNames } = latestOptions.current.noticeOf(
      one,
      latest.current,
    )
    toast(text, {
      id,
      duration: one.until - Date.now(),
      classNames,
      action: { label: 'Undo', onClick: () => undo(one) },
    })
  }
  const offerAgain = useRef(offerUndo)
  useEffect(() => {
    for (const one of removed.current) offerAgain.current(one)
  }, [])

  return {
    /** What to show. */
    saved,
    hasNotices,
    /** What to change: newer than `saved` until the next render. */
    latest: () => latest.current,
    /** What can still come back. */
    removed: (): readonly Removed[] => removed.current,
    /** Saves a change without an undo. */
    save,
    /** The same for a change that is complete, so `beforeSave` isn't called. Gives it. */
    saveAsIs,
    /** Saves the content without something, and offers to put it back. */
    remove: (next: Change, what: Removed) => {
      const { noticeOf } = latestOptions.current
      const idOf = (one: Removed) => noticeOf(one, latest.current).id
      const id = idOf(what)
      const one = { ...what, until: Date.now() + UNDO_TIME }
      removed.current = [
        ...removed.current.filter((other) => idOf(other) !== id),
        one,
      ]
      setHasNotices(true)
      save(next)
      offerUndo(one)
    },
    /**
     * Takes away each "Undo" that has no place to go back to any more. Call it
     * before the `save` or the `remove` that causes it, which tells the next page.
     */
    forget,
  }
}
