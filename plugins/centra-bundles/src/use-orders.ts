import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Bundle } from 'sb-centra-client'
import { announce } from 'ui/lib/announce'
import { leave, leavePlace, leftByPrevious } from 'ui/lib/previous-page'
import { toast } from 'ui/lib/toast'
import { itemsOf } from './bundle-items'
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

/** An order that was removed. */
type RemovedOrder = {
  order: BundleOrder
  /** The bundle is in Centra, and is now in Centra's order. */
  isReset: boolean
}
/** A missing product that was removed from a section. */
type RemovedProduct = {
  bundle: number
  section: number
  product: number
}
type Removed = (RemovedOrder | RemovedProduct) & {
  /** The IDs that were before it, which say its place when others move or go. */
  before: number[]
  until: number
}

/** Of its notice: the same thing is only offered once. */
const idOf = (one: RemovedOrder | RemovedProduct) =>
  'order' in one ? one.order.id : `${one.bundle}/${one.section}/${one.product}`

const noticeOf = (one: Removed) => {
  if ('product' in one) return `Product ${one.product} removed from the order`
  return one.isReset
    ? 'Back to Centra’s order'
    : `The order of bundle ${one.order.id} was removed`
}

const isSame = (
  some: SavedOrders | SavedProblem,
  others: SavedOrders | SavedProblem,
) => JSON.stringify(some) === JSON.stringify(others)

const isId = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

const readRemoved = (value: unknown): Removed | undefined => {
  const { order, isReset, bundle, section, product, before, until } =
    Object(value)
  const left = until - Date.now()
  const isInTime = left > 0 && left <= UNDO_TIME
  const isPlace = Array.isArray(before) && before.every(isId)
  if (!isInTime || !isPlace) return undefined
  if (order === undefined) {
    return [bundle, section, product].every(isId)
      ? { bundle, section, product, before, until }
      : undefined
  }
  const read = readSavedOrders({ format: FORMAT, bundles: [order] })
  if (typeof read !== 'object' || !read.bundles[0]) return undefined
  return { order: read.bundles[0], isReset: isReset === true, before, until }
}

/** What the page before removed, while the story still has what that left. */
const removedByPrevious = (saved: SavedOrders | SavedProblem): Removed[] => {
  const { after, removed } = Object(leftByPrevious(PREVIOUS))
  if (!Array.isArray(removed) || !isSame(after, saved)) return []
  return removed.flatMap((one) => readRemoved(one) ?? [])
}

/**
 * The orders with this one for a section, and with the other sections of its
 * bundle as the editor sees them, so nothing in it is new any more. The sections
 * are in Centra's order, and the ones that it no longer has are at the end.
 */
const withSection = (
  orders: BundleOrder[],
  { id, sections }: Bundle,
  sectionId: number,
  products: number[],
): BundleOrder[] => {
  const before = orders.find((order) => order.id === id)
  const seen = sections.map((section) => ({
    id: section.id,
    products:
      section.id === sectionId
        ? products
        : itemsOf(section, before).map((item) => item.id),
  }))
  const gone = (before?.sections ?? []).filter(
    (one) => !sections.some((section) => section.id === one.id),
  )
  const order = { id, sections: [...seen, ...gone] }
  return before
    ? orders.map((one) => (one === before ? order : one))
    : [...orders, order]
}

/** The orders with other products in a section that has an order. */
const changeProducts = (
  orders: BundleOrder[],
  bundle: number,
  section: number,
  change: (products: number[]) => number[],
): BundleOrder[] =>
  orders.map((order) =>
    order.id === bundle
      ? {
          ...order,
          sections: order.sections.map((one) =>
            one.id === section
              ? { ...one, products: change(one.products) }
              : one,
          ),
        }
      : order,
  )

type Place = { id: number; before: number[] }

/** The IDs with one that was removed, after the nearest that was before it. */
const withId = (ids: number[], { id, before }: Place) => {
  if (ids.includes(id)) return ids
  const nearest = before.findLast((one) => ids.includes(one))
  const index = nearest === undefined ? 0 : ids.indexOf(nearest) + 1
  return ids.toSpliced(index, 0, id)
}

/** What is before an ID, with what was removed earlier and can still come back. */
const beforeOf = (id: number, ids: number[], removed: Place[]) => {
  const all = removed.reduce(withId, ids)
  return all.slice(0, all.indexOf(id))
}

/** The orders with what was removed, in its place. */
const putBack = (orders: BundleOrder[], one: Removed): BundleOrder[] => {
  if ('order' in one) {
    // Instead of a new order that the bundle got meanwhile.
    const { id } = one.order
    const others = orders.filter((order) => order.id !== id)
    const ids = withId(
      others.map((order) => order.id),
      { id, before: one.before },
    )
    return others.toSpliced(ids.indexOf(id), 0, one.order)
  }
  return changeProducts(orders, one.bundle, one.section, (products) =>
    withId(products, { id: one.product, before: one.before }),
  )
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
    for (const one of removed.current) toast.dismiss(idOf(one))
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

  const undo = (one: Removed) => {
    if (!removed.current.includes(one) || typeof latest.current !== 'object') {
      return
    }
    removed.current = removed.current.filter((other) => other !== one)
    save(putBack(latest.current.bundles, one))
    announce('Undone')
  }

  const offerUndo = (one: Removed) =>
    toast(noticeOf(one), {
      id: idOf(one),
      duration: one.until - Date.now(),
      action: { label: 'Undo', onClick: () => undo(one) },
    })
  const offerAgain = useRef(offerUndo)
  useEffect(() => {
    for (const one of removed.current) offerAgain.current(one)
  }, [])

  const remove = (
    bundles: BundleOrder[],
    what: (RemovedOrder | RemovedProduct) & Pick<Removed, 'before'>,
  ) => {
    const one = { ...what, until: Date.now() + UNDO_TIME }
    removed.current = [
      ...removed.current.filter((other) => idOf(other) !== idOf(one)),
      one,
    ]
    save(bundles)
    // Only the modal removes something. The next page has to know that it was
    // here just now, however long ago it opened.
    leavePlace('modal')
    offerUndo(one)
  }

  const removeOrder = (id: number, isReset: boolean) => {
    if (typeof latest.current !== 'object') return
    const { bundles } = latest.current
    const order = bundles.find((bundle) => bundle.id === id)
    if (!order) return
    // The products that were removed from it have no place to go back to.
    const isOfIt = (one: Removed) => 'product' in one && one.bundle === id
    for (const one of removed.current.filter(isOfIt)) toast.dismiss(idOf(one))
    removed.current = removed.current.filter((one) => !isOfIt(one))
    const before = beforeOf(
      id,
      bundles.map((bundle) => bundle.id),
      removed.current.flatMap((one) =>
        'order' in one ? { id: one.order.id, before: one.before } : [],
      ),
    )
    remove(
      bundles.filter((bundle) => bundle !== order),
      { order, isReset, before },
    )
  }

  return {
    saved,
    changes: {
      /** Of a missing bundle. */
      removeOrder: (id: number) => removeOrder(id, false),
      /** Back to Centra's order. */
      resetOrder: (id: number) => removeOrder(id, true),
      /** The IDs are all the products that the section shows, missing ones too. */
      orderSection: (bundle: Bundle, section: number, products: number[]) => {
        if (typeof latest.current !== 'object') return
        save(withSection(latest.current.bundles, bundle, section, products))
      },
      /** A missing one. The new ones stay new, because nobody ordered them. */
      removeProduct: (bundle: number, section: number, product: number) => {
        if (typeof latest.current !== 'object') return
        const { bundles } = latest.current
        const products = bundles
          .find(({ id }) => id === bundle)
          ?.sections.find(({ id }) => id === section)?.products
        if (!products?.includes(product)) return
        const before = beforeOf(
          product,
          products,
          removed.current.flatMap((one) =>
            'product' in one && one.bundle === bundle && one.section === section
              ? { id: one.product, before: one.before }
              : [],
          ),
        )
        remove(
          changeProducts(bundles, bundle, section, (products) =>
            products.filter((id) => id !== product),
          ),
          { bundle, section, product, before },
        )
      },
    },
  }
}

export type OrderChanges = ReturnType<typeof useOrders>['changes']
