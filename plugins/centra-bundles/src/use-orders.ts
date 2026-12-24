import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { announce } from 'ui/lib/announce'
import { leave, leavePlace, leftByPrevious } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import {
  type BundleOrder,
  FORMAT,
  readSavedOrders,
  type SavedOrders,
  type SavedProblem,
} from './saved-orders'

/** How long an "Undo" is offered, also when the modal closes meanwhile. */
const UNDO_TIME = 6000

const PREVIOUS = 'undo'

/** An order that was removed, and where it was. */
type Removed = { order: BundleOrder; index: number; until: number }

const isSame = (
  some: SavedOrders | SavedProblem,
  others: SavedOrders | SavedProblem,
) => JSON.stringify(some) === JSON.stringify(others)

const readRemoved = (value: unknown): Removed | undefined => {
  const { order, index, until } = Object(value)
  const read = readSavedOrders({ format: FORMAT, bundles: [order] })
  if (typeof read !== 'object' || !read.bundles[0]) return undefined
  const left = until - Date.now()
  const isInTime = left > 0 && left <= UNDO_TIME
  return isInTime && Number.isSafeInteger(index) && index >= 0
    ? { order: read.bundles[0], index, until }
    : undefined
}

/** What the page before removed, while the story still has what that left. */
const removedByPrevious = (saved: SavedOrders | SavedProblem): Removed[] => {
  const { after, removed } = Object(leftByPrevious(PREVIOUS))
  if (!Array.isArray(removed) || !isSame(after, saved)) return []
  return removed.flatMap((one) => readRemoved(one) ?? [])
}

/**
 * The orders of the story, and each change to them. They are kept here, because
 * Storyblok takes a moment to give back what was saved. ADR 8 says how an "Undo"
 * goes on in the page that takes the place of this one.
 */
export const useOrders = (
  content: unknown,
  setContent: (content: SavedOrders) => Promise<unknown>,
) => {
  const stored = useMemo(() => readSavedOrders(content), [content])
  const [saved, setSaved] = useState(stored)
  const latest = useRef(saved)
  const [before] = useState(() => removedByPrevious(stored))
  const removed = useRef(before)
  /** The newest save, until Storyblok answers it. */
  const unanswered = useRef<Promise<unknown>>(undefined)

  const show = useCallback((next: SavedOrders | SavedProblem) => {
    latest.current = next
    setSaved(next)
  }, [])

  const leaveRemoved = useCallback(
    () => leave(PREVIOUS, { after: latest.current, removed: removed.current }),
    [],
  )

  useLayoutEffect(() => {
    // Until then, what comes is older than what is here, and is replaced.
    if (unanswered.current || isSame(stored, latest.current)) return
    show(stored)
    // An "Undo" is for the orders that it was made for.
    for (const { order } of removed.current) toast.dismiss(order.id)
    removed.current = []
    leaveRemoved()
  }, [stored, show, leaveRemoved])

  const save = (bundles: BundleOrder[]) => {
    const next: SavedOrders = { format: FORMAT, bundles }
    show(next)
    leaveRemoved()
    const answer = setContent(next)
    unanswered.current = answer
    const forget = () => {
      if (unanswered.current === answer) unanswered.current = undefined
    }
    answer.then(forget, forget)
  }

  const undo = (id: number) => {
    const one = removed.current.find(({ order }) => order.id === id)
    if (!one || typeof latest.current !== 'object') return
    removed.current = removed.current.filter((other) => other !== one)
    save(latest.current.bundles.toSpliced(one.index, 0, one.order))
    announce('Undone')
  }

  const offerUndo = ({ order, until }: Removed) =>
    toast(`The order of bundle ${order.id} was removed`, {
      id: order.id,
      duration: until - Date.now(),
      action: { label: 'Undo', onClick: () => undo(order.id) },
    })
  const offerAgain = useRef(offerUndo)
  useEffect(() => {
    for (const one of removed.current) offerAgain.current(one)
  }, [])

  return {
    saved,
    removeOrder: (id: number) => {
      if (typeof latest.current !== 'object') return
      const { bundles } = latest.current
      const index = bundles.findIndex((bundle) => bundle.id === id)
      const order = bundles[index]
      if (!order) return
      const one = { order, index, until: Date.now() + UNDO_TIME }
      removed.current = [...removed.current, one]
      save(bundles.toSpliced(index, 1))
      // Orders are only removed in the modal. The next page has to know that it
      // was here just now, however long ago it opened.
      leavePlace('modal')
      offerUndo(one)
    },
  }
}
