import { type RefObject, useLayoutEffect, useState } from 'react'
import { drawnAt, EDGE } from './geometry'
import type { Place } from './look'

const CARD = 320
/** From the edges of the pane. */
const MARGIN = 12
/** From the centre of the point. */
const GAP = EDGE - 2 + 12
/** How much of the pane a sheet leaves free. */
const FREE = 0.38

type Measures = {
  /** The place of the point in the pane. */
  x: number
  y: number
  width: number
  height: number
  /** Where the header of the pane ends. */
  top: number
}

/** From the corner of a parent. What is sliding is measured where it goes. */
const offsetIn = (element: HTMLElement, parent: HTMLElement) => {
  let [x, y] = [0, 0]
  let at: Element | null = element
  while (at instanceof HTMLElement && at !== parent) {
    x += at.offsetLeft - (at === element ? 0 : at.scrollLeft)
    y += at.offsetTop - (at === element ? 0 : at.scrollTop)
    at = at.offsetParent
  }
  return { x, y }
}

const limit = (value: number, least: number, most: number) =>
  Math.max(least, Math.min(most, value))

/** The side of the point that has room: right, left, or over and under it. */
const besideOf = ({ x, y, width, height, top }: Measures) => {
  const right = x + GAP
  const left = x - GAP - CARD
  const area = { top: top + MARGIN, bottom: MARGIN }
  // The empty room over and under the card is shared in proportion to where the
  // point is, so that the card is always next to it and inside the pane.
  const [first, last] = [top + MARGIN, height - MARGIN]
  const before = limit((y - first) / (last - first || 1), 0, 1)
  if (right + CARD + MARGIN <= width) return { ...area, left: right, before }
  if (left >= MARGIN) return { ...area, left, before }
  const middle = limit(x - CARD / 2, MARGIN, width - CARD - MARGIN)
  return y - top > (height - top) / 2
    ? { ...area, bottom: height - y + GAP, left: middle, before: 1 }
    : { ...area, top: y + GAP, left: middle, before: 0 }
}

type Elements = {
  pane: RefObject<HTMLElement | null>
  header: RefObject<HTMLElement | null>
  stage: RefObject<HTMLElement | null>
}

/**
 * Where the card of a point is in the pane, and how much the image moves up to
 * leave the point over a sheet. It is measured before anything is seen.
 */
export const useCardPlace = (
  { pane, header, stage }: Elements,
  place: Place | undefined,
) => {
  const [measures, setMeasures] = useState<Measures>()
  const { x, y } = place ?? {}
  useLayoutEffect(() => {
    const elements = [pane.current, stage.current] as const
    const [parent, image] = elements
    if (x === undefined || y === undefined || !parent || !image) return
    const measure = () => {
      const corner = offsetIn(image, parent)
      const at = drawnAt(
        { x, y },
        { width: image.offsetWidth, height: image.offsetHeight },
      )
      // Where there is little height, it scrolls with the image.
      const over = header.current
      const next = {
        x: corner.x + at.x,
        y: corner.y + at.y,
        width: parent.clientWidth,
        height: parent.clientHeight,
        top: over
          ? Math.max(0, offsetIn(over, parent).y + over.offsetHeight)
          : 0,
      }
      setMeasures((now) =>
        JSON.stringify(now) === JSON.stringify(next) ? now : next,
      )
    }
    measure()
    const options = { capture: true, passive: true }
    parent.addEventListener('scroll', measure, options)
    const observer =
      'ResizeObserver' in window ? new ResizeObserver(measure) : undefined
    observer?.observe(parent)
    observer?.observe(image)
    return () => {
      parent.removeEventListener('scroll', measure, options)
      observer?.disconnect()
    }
  }, [x, y, pane, header, stage])

  if (!place || !measures) return { beside: undefined, shift: 0 }
  const { y: from, height } = measures
  return {
    beside: besideOf(measures),
    shift: Math.min(0, Math.round((height * FREE) / 2 - from)),
  }
}
