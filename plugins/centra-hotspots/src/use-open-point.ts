import { useState } from 'react'
import { isSamePlace, type Place, type Point, toPlace } from './look'

/** A saved point, or the place of a new one, which is saved with its first product. */
type Open = { key: number } | { draft: Place }

/** The point whose card is open. It closes when its point disappears. */
export const useOpenPoint = (points: Point[], keys: number[]) => {
  const [stored, setOpen] = useState<Open>()
  const now = (): Open | undefined => {
    if (!stored) return undefined
    if ('key' in stored) return keys.includes(stored.key) ? stored : undefined
    const saved = points.findLastIndex((one) => isSamePlace(one, stored.draft))
    const key = keys[saved]
    return key === undefined ? stored : { key }
  }
  const open = now()
  if (open !== stored) setOpen(open)

  const key = open && 'key' in open ? open.key : undefined
  return {
    key,
    /** Of the saved point. */
    index: key === undefined ? undefined : keys.indexOf(key),
    draft: open && 'draft' in open ? open.draft : undefined,
    open: (index: number) => {
      const key = keys[index]
      if (key !== undefined) setOpen({ key })
    },
    start: (place: Place) => setOpen({ draft: toPlace(place) }),
    close: () => setOpen(undefined),
  }
}

export type OpenPoint = ReturnType<typeof useOpenPoint>
