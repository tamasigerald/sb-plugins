import { useEffect, useState } from 'react'
import { announce } from '#lib/announce'
import { leave, leftByPrevious } from '#lib/previous-page'
import { toast } from '#lib/toast'
import {
  type Bundle,
  centrasOrder,
  itemsOf,
  type Orders,
  readOrders,
  savedOrders,
} from './data'

const without = (orders: Orders, bundle: number): Orders =>
  Object.fromEntries(
    Object.entries(orders).filter(([id]) => Number(id) !== bundle),
  )

const PREVIOUS = 'demo-orders'

/**
 * The orders, which the field and the modal give to each other because the demo
 * saves nothing. Each removal can be undone, until the modal opens or closes.
 */
export function useOrders() {
  const [orders, setOrders] = useState<Orders>(
    () => readOrders(leftByPrevious(PREVIOUS)) ?? savedOrders,
  )
  useEffect(() => leave(PREVIOUS, orders), [orders])

  const offerUndo = (bundle: number, message: string) => {
    const before = orders[bundle]
    toast(message, {
      action: {
        label: 'Undo',
        onClick: () => {
          setOrders((now) =>
            before ? { ...now, [bundle]: before } : without(now, bundle),
          )
          announce('Undone')
        },
      },
    })
  }

  const setSection = (bundle: Bundle, section: number, ids: number[]) =>
    setOrders((now) => ({
      ...now,
      [bundle.id]: {
        ...(now[bundle.id] ?? centrasOrder(bundle)),
        [section]: ids,
      },
    }))

  return {
    orders,
    setSection,
    reset: (isEmpty: boolean) => setOrders(isEmpty ? {} : savedOrders),
    removeProduct: (bundle: Bundle, section: number, id: number) => {
      const data = bundle.sections.find((one) => one.id === section)
      if (!data) return
      offerUndo(bundle.id, `Product ${id} removed from the order`)
      setSection(
        bundle,
        section,
        itemsOf(data, orders[bundle.id]?.[section])
          .map((item) => item.id)
          .filter((one) => one !== id),
      )
    },
    removeOrder: (bundle: number, message: string) => {
      offerUndo(bundle, message)
      setOrders((now) => without(now, bundle))
    },
  }
}
