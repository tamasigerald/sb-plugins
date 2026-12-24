import type { Bundle } from 'sb-centra-client'
import { beforeOf, useSavedContent, withId } from 'ui/hooks/use-saved-content'
import { leavePlace } from 'ui/lib/previous-page'
import { itemsOf } from './bundle-items'
import {
  type BundleOrder,
  FORMAT,
  readSavedOrders,
  type SavedOrders,
  type SavedProblem,
} from './saved-orders'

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
}

/** Of its notice. */
const idOf = (one: Removed) =>
  'order' in one ? one.order.id : `${one.bundle}/${one.section}/${one.product}`

const textOf = (one: Removed) => {
  if ('product' in one) return `Product ${one.product} removed from the order`
  return one.isReset
    ? 'Back to Centra’s order'
    : `The order of bundle ${one.order.id} was removed`
}

const noticeOf = (one: Removed) => ({
  id: idOf(one),
  text: textOf(one),
  undone: 'Undone',
})

const isId = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

const readRemoved = (value: unknown): Removed | undefined => {
  const { order, isReset, bundle, section, product, before } = Object(value)
  if (!Array.isArray(before) || !before.every(isId)) return undefined
  if (order === undefined) {
    return [bundle, section, product].every(isId)
      ? { bundle, section, product, before }
      : undefined
  }
  const read = readSavedOrders({ format: FORMAT, bundles: [order] })
  if (typeof read !== 'object' || !read.bundles[0]) return undefined
  return { order: read.bundles[0], isReset: isReset === true, before }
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

const putBackSaved = (
  now: SavedOrders | SavedProblem,
  one: Removed,
): SavedOrders | undefined =>
  typeof now === 'object'
    ? { format: FORMAT, bundles: putBack(now.bundles, one) }
    : undefined

/** The orders of the story, and each change to them. */
export const useOrders = (
  content: unknown,
  setContent: (content: SavedOrders) => Promise<unknown>,
) => {
  const story = useSavedContent({
    content,
    read: readSavedOrders,
    setContent,
    readRemoved,
    noticeOf,
    putBack: putBackSaved,
  })

  /** Nothing can be changed in what can't be read. */
  const current = () => {
    const now = story.latest()
    return typeof now === 'object' ? now.bundles : undefined
  }

  const remove = (bundles: BundleOrder[], what: Removed) => {
    story.remove({ format: FORMAT, bundles }, what)
    // Only the modal removes something. The next page has to know that it was
    // here just now, however long ago it opened.
    leavePlace('modal')
  }

  const removeOrder = (id: number, isReset: boolean) => {
    const bundles = current()
    const order = bundles?.find((bundle) => bundle.id === id)
    if (!bundles || !order) return
    // The products that were removed from it have no place to go back to.
    story.forget((one) => 'product' in one && one.bundle === id)
    const before = beforeOf(
      id,
      bundles.map((bundle) => bundle.id),
      story
        .removed()
        .flatMap((one) =>
          'order' in one ? { id: one.order.id, before: one.before } : [],
        ),
    )
    remove(
      bundles.filter((bundle) => bundle !== order),
      { order, isReset, before },
    )
  }

  return {
    saved: story.saved,
    changes: {
      /** Of a missing bundle. */
      removeOrder: (id: number) => removeOrder(id, false),
      /** Back to Centra's order. */
      resetOrder: (id: number) => removeOrder(id, true),
      /** The IDs are all the products that the section shows, missing ones too. */
      orderSection: (bundle: Bundle, section: number, products: number[]) => {
        const bundles = current()
        if (!bundles) return
        story.save({
          format: FORMAT,
          bundles: withSection(bundles, bundle, section, products),
        })
      },
      /** A missing one. The new ones stay new, because nobody ordered them. */
      removeProduct: (bundle: number, section: number, product: number) => {
        const bundles = current()
        const products = bundles
          ?.find(({ id }) => id === bundle)
          ?.sections.find(({ id }) => id === section)?.products
        if (!bundles || !products?.includes(product)) return
        const before = beforeOf(
          product,
          products,
          story
            .removed()
            .flatMap((one) =>
              'product' in one &&
              one.bundle === bundle &&
              one.section === section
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
