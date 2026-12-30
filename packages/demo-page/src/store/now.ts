// What the store shows now. After each change of the story it asks again, and it
// keeps what it has until every answer is there, so it is never seen in parts.
import { useSyncExternalStore } from 'react'
import { demoBundles } from 'ui/demo/catalogue'
import {
  type Look,
  readLook,
} from '../../../../plugins/centra-hotspots/store/look.ts'
import { readProducts } from '../../../../plugins/centra-hotspots/store/look-storefront.ts'
import type { Type } from '../../../../plugins/centra-picker/store/picked-items.ts'
import { readPicked } from '../../../../plugins/centra-picker/store/requests-storefront.ts'
import { PLUGINS } from '../plugins.ts'
import { shownOf } from '../shown.ts'
import { type Card, cardOf, request } from './catalogue.ts'

type Now = {
  look: Look<Card> | null
  picked: { type: Type; items: Card[] }
  /** What `centra-bundles` saved. */
  orders: unknown
  /** The ID of the bundle that is shown. */
  bundle: number
}

let now: Now | undefined
let turn = 0
const listeners = new Set<() => void>()

const show = (next: Now) => {
  now = next
  for (const changed of listeners) changed()
}

const orderIn = (orders: unknown, id: number) =>
  JSON.stringify(
    Object(orders).bundles?.find((one: { id: number }) => one.id === id),
  )

const changedBundle = (before: unknown, after: unknown) =>
  demoBundles.find(({ id }) => orderIn(before, id) !== orderIn(after, id))?.id

const readShown = async () => {
  const saved = shownOf('centra-hotspots')
  const selection = shownOf('centra-picker')
  const { type }: { type: Type } = Object(selection)
  const [products, items] = await Promise.all([
    readProducts(saved, request),
    readPicked(selection, type, request),
  ])
  const cards = products.map((one) => cardOf('product', one))
  return {
    look: readLook(saved, cards),
    picked: { type, items: items.map((one) => cardOf(type, one)) },
    orders: shownOf('centra-bundles'),
  }
}

/** The story can have changed before the store was there. */
const startOrders = PLUGINS.find(({ id }) => id === 'centra-bundles')?.start

export const update = async () => {
  turn += 1
  const own = turn
  const next = await readShown()
  // A later change has asked again.
  if (own !== turn) return
  const bundle =
    changedBundle(now?.orders ?? startOrders, next.orders) ??
    now?.bundle ??
    demoBundles[0]?.id ??
    0
  show({ ...next, bundle })
}

export const chooseBundle = (bundle: number) => {
  if (now) show({ ...now, bundle })
}

const subscribe = (changed: () => void) => {
  listeners.add(changed)
  return () => {
    listeners.delete(changed)
  }
}

export const useNow = () => useSyncExternalStore(subscribe, () => now)
