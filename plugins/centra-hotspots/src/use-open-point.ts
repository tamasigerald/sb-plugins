import { useState } from 'react'
import {
  type KeyedPoint,
  type NewPlace,
  newKey,
  type Place,
  toPlace,
} from './look'

/** `draft` is the place of a new one, which is saved with its first product. */
type Open = { key: number; draft?: Place }

/** The point whose card is open. It closes when its point disappears. */
export const useOpenPoint = (points: KeyedPoint[]) => {
  const [stored, setOpen] = useState<Open>()
  const saved = points.findIndex((point) => point.key === stored?.key)
  const now = (): Open | undefined => {
    if (!stored?.draft) return saved < 0 ? undefined : stored
    return saved < 0 ? stored : { key: stored.key }
  }
  const open = now()
  if (open !== stored) setOpen(open)

  const { key, draft } = open ?? {}
  const isSaved = key !== undefined && !draft
  return {
    /** Of the saved point. */
    key: isSaved ? key : undefined,
    index: isSaved ? saved : undefined,
    /** With the key that the point will have. */
    draft: draft && { ...draft, key },
    open: (index: number) => {
      const key = points[index]?.key
      if (key !== undefined) setOpen({ key })
    },
    /** With a key, it is a point that was there. */
    start: ({ key = newKey(), ...place }: NewPlace) =>
      setOpen({ key, draft: toPlace(place) }),
    close: () => setOpen(undefined),
  }
}

export type OpenPoint = ReturnType<typeof useOpenPoint>
