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
type RemovedOrder = {
  order: BundleOrder
  index: number
  /** The bundle is in Centra, and is now in Centra's order. */
  isReset: boolean
}
/** A missing product that was removed from a section, and where it was. */
type RemovedProduct = {
  bundle: number
  section: number
  product: number
  index: number
}
type Removed = (RemovedOrder | RemovedProduct) & { until: number }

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

const isAtLeast = (least: number, value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= least

const readRemoved = (value: unknown): Removed | undefined => {
  const { order, isReset, bundle, section, product, index, until } =
    Object(value)
  const left = until - Date.now()
  const isInTime = left > 0 && left <= UNDO_TIME
  if (!isInTime || !isAtLeast(0, index)) return undefined
  if (order === undefined) {
    return [bundle, section, product].every((id) => isAtLeast(1, id))
      ? { bundle, section, product, index, until }
      : undefined
  }
  const read = readSavedOrders({ format: FORMAT, bundles: [order] })
  if (typeof read !== 'object' || !read.bundles[0]) return undefined
  return { order: read.bundles[0], isReset: isReset === true, index, until }
}

/** What the page before removed, while the story still has what that left. */
const removedByPrevious = (saved: SavedOrders | SavedProblem): Removed[] => {
  const { after, removed } = Object(leftByPrevious(PREVIOUS))
  if (!Array.isArray(removed) || !isSame(after, saved)) return []
  return removed.flatMap((one) => readRemoved(one) ?? [])
}

/** The orders with another one for a section, or with a new one for its bundle. */
const withSection = (
  orders: BundleOrder[],
  { id, sections }: Bundle,
  sectionId: number,
  products: number[],
): BundleOrder[] => {
  const section = { id: sectionId, products }
  const before = orders.find((order) => order.id === id)
  if (!before) {
    const centras = sections.map(({ id, products }) => ({
      id,
      products: products.map((product) => product.id),
    }))
    const order = {
      id,
      sections: centras.map((one) => (one.id === sectionId ? section : one)),
    }
    return [...orders, order]
  }
  const isThere = before.sections.some((one) => one.id === sectionId)
  const order = {
    id,
    sections: isThere
      ? before.sections.map((one) => (one.id === sectionId ? section : one))
      : [...before.sections, section],
  }
  return orders.map((one) => (one === before ? order : one))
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

/** The orders with what was removed, in its place. */
const putBack = (orders: BundleOrder[], one: Removed): BundleOrder[] => {
  if ('order' in one) {
    // Instead of a new order that the bundle got meanwhile.
    return orders
      .filter(({ id }) => id !== one.order.id)
      .toSpliced(one.index, 0, one.order)
  }
  return changeProducts(orders, one.bundle, one.section, (products) =>
    products.includes(one.product)
      ? products
      : products.toSpliced(one.index, 0, one.product),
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
    what: RemovedOrder | RemovedProduct,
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
    const index = bundles.findIndex((bundle) => bundle.id === id)
    const order = bundles[index]
    if (!order) return
    // The products that were removed from it have no place to go back to.
    const isOfIt = (one: Removed) => 'product' in one && one.bundle === id
    for (const one of removed.current.filter(isOfIt)) toast.dismiss(idOf(one))
    removed.current = removed.current.filter((one) => !isOfIt(one))
    remove(bundles.toSpliced(index, 1), { order, index, isReset })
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
        const index = bundles
          .find(({ id }) => id === bundle)
          ?.sections.find(({ id }) => id === section)
          ?.products.indexOf(product)
        if (index === undefined || index < 0) return
        remove(
          changeProducts(bundles, bundle, section, (products) =>
            products.filter((id) => id !== product),
          ),
          { bundle, section, product, index },
        )
      },
    },
  }
}

export type OrderChanges = ReturnType<typeof useOrders>['changes']
