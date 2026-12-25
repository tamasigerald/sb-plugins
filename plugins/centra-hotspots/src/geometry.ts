import { type Place, toPlace } from './look'

/** A place of the window, in pixels. */
export type Pixels = { x: number; y: number }
/** The image, where it is in the window. */
export type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
type Size = Pick<Box, 'width' | 'height'>

/** Half of a point with its border and its line, so that it is drawn whole. */
export const EDGE = 16

/** How far from the centre of a point a press is still on it. */
export const PRESS = { mouse: 18, touch: 26 }
/** How far from it a dropped product is still added to it. */
export const DROP = 28
/** What is dragged from a list with a finger is left so much over it. */
export const LIFT = 44

const drawn = (percentage: number, length: number) =>
  Math.max(EDGE, Math.min(length - EDGE, (length * percentage) / 100))

/** Where the centre of a point is seen, from the corner of the image. */
export const drawnAt = ({ x, y }: Place, { width, height }: Size): Pixels => ({
  x: drawn(x, width),
  y: drawn(y, height),
})

/** Where a point is exactly, also when it isn't drawn whole there. */
export const pixelsAt = ({ x, y }: Place, { width, height }: Size): Pixels => ({
  x: (width * x) / 100,
  y: (height * y) / 100,
})

/** The same as `drawnAt`, for a style. */
export const styleAt = ({ x, y }: Place) => ({
  left: `clamp(${EDGE}px, ${x}%, 100% - ${EDGE}px)`,
  top: `clamp(${EDGE}px, ${y}%, 100% - ${EDGE}px)`,
})

/** The nearest place of the image. */
export const placeAt = (at: Pixels, box: Box): Place =>
  toPlace({
    x: ((at.x - box.left) / (box.width || 1)) * 100,
    y: ((at.y - box.top) / (box.height || 1)) * 100,
  })

/** The indexes of the points at most so far from there, the nearest one first. */
export const pointsNear = (
  points: Place[],
  at: Pixels,
  box: Box,
  farthest: number,
) =>
  points
    .map((point, index) => {
      const { x, y } = drawnAt(point, box)
      const distance = Math.hypot(at.x - box.left - x, at.y - box.top - y)
      return { index, distance }
    })
    .filter(({ distance }) => distance <= farthest)
    .sort((one, other) => one.distance - other.distance)
    .map(({ index }) => index)
