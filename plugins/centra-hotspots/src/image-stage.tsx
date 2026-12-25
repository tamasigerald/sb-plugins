import {
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
  useId,
  useRef,
  useState,
} from 'react'
import { announce } from 'ui/lib/announce'
import { ImageOffIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import { type Pixels, PRESS, placeAt, pointsNear, styleAt } from './geometry'
import { type Place, type Point, toPlace } from './look'
import { inList, placeText } from './look-rows'
import { PointMark } from './point-mark'
import type { ImageFile } from './use-image-file'
import type { OpenPoint } from './use-open-point'

/** Farther than this, what started as a press is something else. */
const LONGEST_PRESS = 10
/** After this, a click isn't the end of a press that was already heard. */
const LATEST_CLICK = 500

/** An arrow moves this much of the image, or five times more with Shift. */
const STEP = 1
const ARROWS: Record<string, Pixels> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
}

const stepFrom = (
  { x, y }: Place,
  { key, shiftKey }: Pick<KeyboardEvent, 'key' | 'shiftKey'>,
) => {
  const arrow = ARROWS[key]
  const times = shiftKey ? 5 : 1
  return arrow && toPlace({ x: x + arrow.x * times, y: y + arrow.y * times })
}

type Press = {
  pointer: number
  from: Pixels
  /** The indexes of the points that are there, the nearest one first. */
  near: number[]
}

type Props = {
  ref?: Ref<HTMLDivElement>
  imageRef?: Ref<HTMLDivElement>
  file: ImageFile
  ratio: number
  /** For a screen reader. */
  label: string
  /** In the list view there are no points, and nothing to press. */
  hasPoints: boolean
  points: Point[]
  keys: number[]
  opened: OpenPoint
  /** The product that the pointer is over in the list. */
  pointedAt?: number
  nameOf: (id: number) => string
  isMissing: (id: number) => boolean
  onMove: (index: number, place: Place) => void
  onRemove: (index: number) => void
}

/** The image with its points, where they are made and opened. */
export function ImageStage({
  ref,
  imageRef,
  file,
  ratio,
  label,
  hasPoints,
  points,
  keys,
  opened,
  pointedAt,
  nameOf,
  isMissing,
  onMove,
  onRemove,
}: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const helpId = useId()
  const press = useRef<Press>(undefined)
  const lastPress = useRef(Number.NEGATIVE_INFINITY)
  const [cross, setCross] = useState<Place>({ x: 50, y: 50 })
  /** A point that the arrows are moving. It is saved when they stop. */
  const [moving, setMoving] = useState<{ key: number; place: Place }>()
  const placeOf = (index: number) =>
    moving && moving.key === keys[index]
      ? moving.place
      : (points[index] as Place)
  const hasCard = opened.key !== undefined || opened.draft !== undefined

  const boxNow = () => stage.current?.getBoundingClientRect() ?? new DOMRect()
  const startPress = (event: PointerEvent) => {
    if (!hasPoints || !event.isPrimary || event.button !== 0) return
    const from = { x: event.clientX, y: event.clientY }
    const radius = event.pointerType === 'touch' ? PRESS.touch : PRESS.mouse
    press.current = {
      pointer: event.pointerId,
      from,
      near: pointsNear(points, from, boxNow(), radius),
    }
  }
  const endPress = (event: PointerEvent) => {
    const started = press.current
    press.current = undefined
    if (started?.pointer !== event.pointerId) return
    lastPress.current = event.timeStamp
    const at = { x: event.clientX, y: event.clientY }
    const { from, near } = started
    if (Math.hypot(at.x - from.x, at.y - from.y) > LONGEST_PRESS) return
    if (near.length > 0) {
      // Pressing again selects the next one of those that are close.
      const now = near.indexOf(opened.index ?? -1)
      opened.open(near[(now + 1) % near.length] as number)
      return
    }
    // While a card is open, it is only closed.
    if (hasCard) opened.close()
    else opened.start(placeAt(at, boxNow()))
  }

  const moveCross = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      opened.start(cross)
      return
    }
    const place = stepFrom(cross, event)
    if (!place) return
    event.preventDefault()
    setCross(place)
    announce(placeText(place))
  }
  const changePoint = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onRemove(index)
      return
    }
    const key = keys[index]
    const place = stepFrom(placeOf(index), event)
    if (!place || key === undefined) return
    event.preventDefault()
    setMoving({ key, place })
    announce(placeText(place))
  }
  const saveMoved = (index: number) => {
    if (!moving || moving.key !== keys[index]) return
    onMove(index, moving.place)
    setMoving(undefined)
  }

  return (
    <div
      ref={(element) => {
        stage.current = element
        if (typeof ref === 'function') ref(element)
        else if (ref) ref.current = element
      }}
      data-slot="image-stage"
      className={cn(
        'relative select-none [-webkit-touch-callout:none]',
        hasPoints && 'cursor-crosshair',
      )}
      style={{ aspectRatio: ratio, width: '100%' }}
      onPointerDown={startPress}
      onPointerUp={endPress}
      onPointerCancel={() => {
        press.current = undefined
      }}
    >
      <Picture
        file={file}
        label={hasPoints ? '' : label}
      />
      {hasPoints && (
        <>
          <div
            ref={imageRef}
            // The arrows move the cross, so a screen reader has to leave them.
            role="application"
            aria-label={label}
            aria-describedby={helpId}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: it is how the keyboard makes a point
            tabIndex={0}
            onKeyDown={moveCross}
            className="group absolute inset-0 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            <Cross
              {...cross}
              className="hidden group-focus-visible:block"
            />
          </div>
          <p
            id={helpId}
            className="sr-only"
          >
            Move the cross with the arrow keys, and press Enter to make a point
            there. It is {placeText(cross)}.
          </p>
          <ul
            // biome-ignore lint/a11y/noRedundantRoles: Safari forgets that a list without bullets is one
            role="list"
            aria-label="Points"
          >
            {points.map((point, index) => {
              const place = placeOf(index)
              const isOpen = opened.index === index
              const missing = point.products.filter(isMissing).length
              const isPointedAt =
                pointedAt !== undefined && point.products.includes(pointedAt)
              return (
                <li
                  key={keys[index]}
                  className={cn(
                    'absolute size-0',
                    // On top, so that nothing takes the pointer from it.
                    isOpen && 'z-1',
                  )}
                  style={styleAt(place)}
                >
                  <button
                    type="button"
                    data-slot="point"
                    aria-label={`Point ${index + 1}, ${placeText(place)}: ${inList(point.products.map(nameOf))}${missing > 0 ? `. ${missing} missing` : ''}`}
                    aria-expanded={isOpen}
                    onClick={({ detail, timeStamp }) => {
                      const isHeard =
                        detail > 0 &&
                        timeStamp - lastPress.current < LATEST_CLICK
                      if (!isHeard) opened.open(index)
                    }}
                    onKeyDown={(event) => changePoint(event, index)}
                    onKeyUp={() => saveMoved(index)}
                    onBlur={() => saveMoved(index)}
                    className="-translate-1/2 absolute rounded-full focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-3"
                  >
                    <PointMark
                      number={index + 1}
                      isOpen={isOpen}
                      hasMissing={missing > 0}
                      className={cn(
                        'transition-transform duration-150 ease-out motion-reduce:transition-none',
                        isPointedAt && 'scale-125 ring-6 ring-primary/40',
                      )}
                    />
                  </button>
                </li>
              )
            })}
          </ul>
          {opened.draft && (
            <span
              data-slot="new-point"
              className="absolute size-0"
              style={styleAt(opened.draft)}
            >
              <PointMark className="-translate-1/2 absolute" />
            </span>
          )}
        </>
      )}
    </div>
  )
}

function Picture({ file, label }: { file: ImageFile; label: string }) {
  const { src, isLoaded, isBroken } = file
  if (isBroken) {
    return (
      <span className="grid size-full place-items-center bg-muted text-faint">
        <ImageOffIcon
          aria-hidden
          className="size-8"
        />
        {label && (
          <span
            role="img"
            aria-label={label}
          />
        )}
      </span>
    )
  }
  return (
    <>
      <img
        // Another element, so that the old image isn't there until this one is.
        key={src}
        src={src}
        alt={label}
        decoding="async"
        draggable={false}
        onLoad={file.onLoad}
        onError={file.onError}
        // All of it at once, and not from its top as it arrives.
        className={cn('size-full', !isLoaded && 'opacity-0')}
      />
      {!isLoaded && (
        <span className="absolute inset-0 animate-pulse bg-secondary motion-reduce:animate-none" />
      )}
    </>
  )
}

/** Two lines that say the exact place, on any image. */
function Cross({ x, y, className }: Place & { className?: string }) {
  const line = 'absolute bg-white outline-1 outline-black/60'
  return (
    <span
      aria-hidden
      data-slot="cross"
      className={cn('pointer-events-none', className)}
    >
      <span
        className={cn(line, 'inset-y-0 -ml-px w-0.5')}
        style={{ left: `${x}%` }}
      />
      <span
        className={cn(line, 'inset-x-0 -mt-px h-0.5')}
        style={{ top: `${y}%` }}
      />
    </span>
  )
}
