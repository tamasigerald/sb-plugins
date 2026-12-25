import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import { type Pixels, PRESS, pixelsAt, placeAt, pointsNear } from './geometry'
import { isSamePlace, type KeyedPoint, type Place } from './look'
import { useEdgeScroll } from './use-edge-scroll'
import type { OpenPoint } from './use-open-point'

/** A point is dragged after so many pixels. */
const DRAG = { mouse: 3, touch: 6 }
/** Once farther than this, what started as a press is something else. */
const LONGEST_PRESS = 10
/** After this, a click isn't the end of a press that was already heard. */
const LATEST_CLICK = 500

type Press = {
  pointer: number
  isTouch: boolean
  from: Pixels
  at: Pixels
  /** The indexes of the points that are there, the nearest one first. */
  near: number[]
  /**
   * What moves with the pointer, and how far from its saved place it was taken.
   * At an edge it is drawn somewhere else, and would leave the edge.
   */
  held?: { key: number; offset: Pixels }
  isDrag: boolean
  /** Safari scrolls the image without `pointercancel`, also there and back. */
  wasFar: boolean
}

export type DraggedPoint = { key: number; place: Place; isTouch: boolean }

type Props = {
  stage: RefObject<HTMLElement | null>
  /** A point is never left where nobody sees it. */
  pane: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLElement | null>
  isEnabled: boolean
  points: KeyedPoint[]
  opened: OpenPoint
  onMove: (index: number, place: Place) => void
}

/** What the pointer or a finger does on the image: it opens, makes and moves points. */
export const useStagePress = ({
  stage,
  pane,
  scroller,
  isEnabled,
  points,
  opened,
  onMove,
}: Props) => {
  const press = useRef<Press>(undefined)
  const lastPress = useRef(Number.NEGATIVE_INFINITY)
  const [dragged, setDragged] = useState<DraggedPoint>()
  const edge = useEdgeScroll(scroller)

  const boxNow = () => stage.current?.getBoundingClientRect() ?? new DOMRect()
  const placeNow = ({ at, held }: Press) => {
    const { x = 0, y = 0 } = held?.offset ?? {}
    const { left, right, top, bottom } =
      pane.current?.getBoundingClientRect() ?? boxNow()
    const seen = {
      x: Math.max(left, Math.min(right, at.x - x)),
      y: Math.max(top, Math.min(bottom, at.y - y)),
    }
    return placeAt(seen, boxNow())
  }
  /** It never goes under the finger: the image can scroll under a still one. */
  const show = (now: Press) => {
    if (!now.held) return
    const { key } = now.held
    setDragged({ key, place: placeNow(now), isTouch: now.isTouch })
  }
  const end = () => {
    press.current = undefined
    edge.stop()
    setDragged(undefined)
  }

  const isDragging = dragged !== undefined
  const cancel = useEffectEvent(end)
  useEffect(() => {
    if (!isDragging) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Only for the drag, and not for the card or the modal.
      event.preventDefault()
      event.stopImmediatePropagation()
      cancel()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isDragging])

  return {
    dragged,
    /** The keyboard clicks without a press. */
    isHeard: ({ detail, timeStamp }: { detail: number; timeStamp: number }) =>
      detail > 0 && timeStamp - lastPress.current < LATEST_CLICK,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (!isEnabled || !event.isPrimary || event.button !== 0) return
        const from = { x: event.clientX, y: event.clientY }
        const isTouch = event.pointerType === 'touch'
        const box = boxNow()
        const radius = isTouch ? PRESS.touch : PRESS.mouse
        const near = pointsNear(points, from, box, radius)
        // The open one keeps the pointer, so it can be taken away from others.
        const index = near.find((one) => one === opened.index) ?? near[0]
        const point = index === undefined ? undefined : points[index]
        const centre = point && pixelsAt(point, box)
        press.current = {
          pointer: event.pointerId,
          isTouch,
          from,
          at: from,
          near,
          isDrag: false,
          wasFar: false,
          held:
            point && centre
              ? {
                  key: point.key,
                  offset: {
                    x: from.x - box.left - centre.x,
                    y: from.y - box.top - centre.y,
                  },
                }
              : undefined,
        }
      },
      onPointerMove: (event: PointerEvent) => {
        const now = press.current
        if (now?.pointer !== event.pointerId) return
        now.at = { x: event.clientX, y: event.clientY }
        const { from, at, isTouch } = now
        const distance = Math.hypot(at.x - from.x, at.y - from.y)
        if (distance > LONGEST_PRESS) now.wasFar = true
        if (!now.held) return
        if (!now.isDrag) {
          if (distance < (isTouch ? DRAG.touch : DRAG.mouse)) return
          now.isDrag = true
          stage.current?.setPointerCapture?.(event.pointerId)
        }
        show(now)
        edge.follow(at, from, () => show(now))
      },
      onPointerUp: (event: PointerEvent) => {
        const ended = press.current
        if (ended?.pointer !== event.pointerId) return
        lastPress.current = event.timeStamp
        ended.at = { x: event.clientX, y: event.clientY }
        const { from, at, near, held, isDrag, wasFar } = ended
        const place = placeNow(ended)
        end()
        if (isDrag) {
          const index = points.findIndex(({ key }) => key === held?.key)
          const point = points[index]
          if (point && !isSamePlace(point, place)) onMove(index, place)
          return
        }
        const distance = Math.hypot(at.x - from.x, at.y - from.y)
        if (wasFar || distance > LONGEST_PRESS) return
        if (near.length > 0) {
          // Pressing again selects the next one of those that are close.
          const now = near.indexOf(opened.index ?? -1)
          opened.open(near[(now + 1) % near.length] as number)
          return
        }
        // While a card is open, it is only closed.
        if (opened.key !== undefined || opened.draft) opened.close()
        else opened.start(placeAt(at, boxNow()))
      },
      onPointerCancel: end,
    },
  }
}
