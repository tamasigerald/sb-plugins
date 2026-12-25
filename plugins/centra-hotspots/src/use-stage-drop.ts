import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import type { Pointer } from 'ui/components/sortable-list'
import { DROP, LIFT, type Pixels, placeAt, pointsNear } from './geometry'
import type { Place, Point } from './look'

/** Where a product would go. */
export type Target =
  | { place: Place }
  /** `isIn` when that point has the product already. */
  | { index: number; isIn: boolean }

export type Drop = {
  id: number
  /** The index of the point that it is dragged out of. */
  from?: number
  target: Target
  /** Where it would be left. */
  at: Pixels
}

export type StageHandle = {
  /** A product is dragged. Gives where it would go, or nothing outside the image. */
  over: (id: number, pointer: Pointer, from?: number) => Target | undefined
  leave: () => void
}

const isInside = ({ x, y }: Pixels, element: HTMLElement | null) => {
  if (!element) return false
  const { left, right, top, bottom } = element.getBoundingClientRect()
  return x >= left && x <= right && y >= top && y <= bottom
}

type Props = {
  stage: RefObject<HTMLElement | null>
  pane: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLElement | null>
  /** It covers a part of the image. */
  card: RefObject<HTMLElement | null>
  isEnabled: boolean
  points: Point[]
}

/** A product of a list that is dragged over the image. */
export const useStageDrop = ({
  stage,
  pane,
  scroller,
  card,
  isEnabled,
  points,
}: Props) => {
  const [drop, setDrop] = useState<Drop>()
  const last = useRef<Parameters<StageHandle['over']>>(undefined)

  const over: StageHandle['over'] = (...call) => {
    const [id, pointer, from] = call
    // A finger hides what is under it.
    const at = { x: pointer.x, y: pointer.y - (pointer.isTouch ? LIFT : 0) }
    const image = stage.current
    if (
      !isEnabled ||
      !image ||
      !isInside(at, image) ||
      !isInside(at, pane.current) ||
      !isInside(at, scroller.current) ||
      isInside(at, card.current)
    ) {
      return undefined
    }
    const box = image.getBoundingClientRect()
    const [index] = pointsNear(points, at, box, DROP)
    const target =
      index === undefined
        ? { place: placeAt(at, box) }
        : { index, isIn: points[index]?.products.includes(id) ?? false }
    last.current = call
    setDrop({ id, from, target, at })
    return target
  }

  // The image also scrolls while the pointer rests at its edge.
  const isOver = drop !== undefined
  const overAgain = useEffectEvent(() => {
    if (last.current) over(...last.current)
  })
  useEffect(() => {
    const element = scroller.current
    if (!isOver || !element) return
    const onScroll = () => overAgain()
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => element.removeEventListener('scroll', onScroll)
  }, [isOver, scroller])

  const handle: StageHandle = {
    over,
    leave: () => {
      last.current = undefined
      setDrop(undefined)
    },
  }
  return { drop, handle }
}
