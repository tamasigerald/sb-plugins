import { type RefObject, useEffect, useRef } from 'react'
import type { Pixels } from './geometry'

/** From an edge, in pixels. */
const ZONE = 40
/** At the edge and past it, in pixels each second. */
const FASTEST = 900

/** From -1 to 1: how much an edge pulls. Only what goes towards it is pulled. */
const pullOf = (at: number, from: number, start: number, end: number) => {
  const pull =
    at < start + ZONE
      ? -Math.min(1, (start + ZONE - at) / ZONE)
      : Math.max(0, Math.min(1, (at - end + ZONE) / ZONE))
  return pull * (at - from) > 0 ? pull : 0
}

/** Scrolls while something is dragged to an edge, also when the pointer rests. */
export const useEdgeScroll = (scroller: RefObject<HTMLElement | null>) => {
  const frame = useRef(0)
  const stop = () => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  return {
    /** Call it at each move. `onScroll` is for what follows the pointer. */
    follow: (at: Pixels, from: Pixels, onScroll: () => void) => {
      stop()
      let last = performance.now()
      const scroll = (now: number) => {
        const element = scroller.current
        if (!element) return
        const { left, right, top, bottom } = element.getBoundingClientRect()
        const step = (FASTEST * Math.min(50, Math.max(0, now - last))) / 1000
        const by = {
          x: pullOf(at.x, from.x, left, right) * step,
          y: pullOf(at.y, from.y, top, bottom) * step,
        }
        last = now
        if (by.x === 0 && by.y === 0 && step > 0) return
        const before = [element.scrollLeft, element.scrollTop]
        element.scrollLeft += by.x
        element.scrollTop += by.y
        if (
          element.scrollLeft !== before[0] ||
          element.scrollTop !== before[1]
        ) {
          onScroll()
        }
        frame.current = requestAnimationFrame(scroll)
      }
      frame.current = requestAnimationFrame(scroll)
    },
    stop,
  }
}
