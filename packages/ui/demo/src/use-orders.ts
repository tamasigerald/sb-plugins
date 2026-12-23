import { useState } from 'react'
import { announce } from '#lib/announce'
import { toast } from '#lib/toast'
import {
  type Bundle,
  centrasOrder,
  itemsOf,
  type Orders,
  savedOrders,
} from './data'

const without = (orders: Orders, bundle: number): Orders =>
  Object.fromEntries(
    Object.entries(orders).filter(([id]) => Number(id) !== bundle),
  )

/** The orders of the story. Each removal can be undone. */
export function useOrders() {
  const [orders, setOrders] = useState<Orders>(savedOrders)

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
