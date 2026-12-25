import { useState } from 'react'
import { isSamePlace, type Point } from './look'

type Known = { points: Point[]; keys: number[]; next: number }

const hasSameProducts = (one: Point, other: Point) =>
  String(one.products) === String(other.products)

/** The ones that say best which point it is, first. */
const SAME = [
  (one: Point, other: Point) =>
    isSamePlace(one, other) && hasSameProducts(one, other),
  isSamePlace,
  hasSameProducts,
]

/** Gives each point the key that it had, wherever it is and whatever it has now. */
export const followPoints = (before: Known, points: Point[]): Known => {
  const keys: (number | undefined)[] = points.map(() => undefined)
  for (const isSame of SAME) {
    for (const [index, point] of points.entries()) {
      if (keys[index] !== undefined) continue
      keys[index] = before.keys.find((key, at) => {
        const old = before.points[at]
        return old && !keys.includes(key) && isSame(old, point)
      })
    }
  }
  let { next } = before
  return { points, keys: keys.map((key) => key ?? next++), next }
}

/**
 * What a story saves has nothing that says which point is which, and their
 * numbers change when one is removed. These keys only live in this page.
 */
export const usePointKeys = (points: Point[]) => {
  const [known, setKnown] = useState<Known>(() =>
    followPoints({ points: [], keys: [], next: 1 }, points),
  )
  if (known.points === points) return known.keys
  const now = followPoints(known, points)
  setKnown(now)
  return now.keys
}
