import {
  type KeyboardEvent,
  type Ref,
  type RefObject,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { announce } from 'ui/lib/announce'
import { ImageOffIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import { DropLabel } from './drop-label'
import { type Pixels, styleAt } from './geometry'
import { type KeyedPoint, type Place, toPlace } from './look'
import { inList, placeText } from './look-rows'
import { PointMark } from './point-mark'
import type { ImageFile } from './use-image-file'
import type { OpenPoint } from './use-open-point'
import { type StageHandle, useStageDrop } from './use-stage-drop'
import { useStagePress } from './use-stage-press'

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

type Props = {
  ref?: Ref<HTMLDivElement>
  imageRef?: Ref<HTMLDivElement>
  /** For a product that is dragged from a list. */
  dropRef?: Ref<StageHandle>
  /** What is seen of the image is in it. */
  pane: RefObject<HTMLElement | null>
  /** The image scrolls in it when it is very wide. */
  scroller: RefObject<HTMLElement | null>
  /** The card of the open point, which covers a part of the image. */
  cardRef: RefObject<HTMLElement | null>
  file: ImageFile
  ratio: number
  /** For a screen reader. */
  label: string
  /** In the list view there are no points, and nothing to press. */
  hasPoints: boolean
  points: KeyedPoint[]
  opened: OpenPoint
  /** The product that the pointer is over in the list. */
  pointedAt?: number
  nameOf: (id: number) => string
  pictureOf: (id: number) => string | undefined
  isMissing: (id: number) => boolean
  onMove: (index: number, place: Place) => void
  onRemove: (index: number) => void
  /** The key of the point that the pointer is moving, or none. */
  onDrag: (key?: number) => void
}

/** The image with its points, where they are made and opened. */
export function ImageStage({
  ref,
  imageRef,
  dropRef,
  pane,
  scroller,
  cardRef,
  file,
  ratio,
  label,
  hasPoints,
  points,
  opened,
  pointedAt,
  nameOf,
  pictureOf,
  isMissing,
  onMove,
  onRemove,
  onDrag,
}: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const helpId = useId()
  const [cross, setCross] = useState<Place>({ x: 50, y: 50 })
  /** A point that the arrows are moving. It is saved when they stop. */
  const [moving, setMoving] = useState<{ key: number; place: Place }>()
  const { dragged, isHeard, handlers } = useStagePress({
    stage,
    pane,
    scroller,
    isEnabled: hasPoints,
    points,
    opened,
    onMove,
  })
  const { drop, handle } = useStageDrop({
    stage,
    pane,
    scroller,
    card: cardRef,
    points,
    draft: opened.draft,
  })
  useImperativeHandle(dropRef, () => handle)
  const draggedKey = dragged?.key
  useLayoutEffect(() => onDrag(draggedKey), [draggedKey, onDrag])

  const placeOf = (point: KeyedPoint) =>
    [dragged, moving].find((one) => one?.key === point.key)?.place ?? point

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
  const changePoint = (
    event: KeyboardEvent,
    point: KeyedPoint,
    index: number,
  ) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      // An arrow can still be held, and an undo brings the same point back.
      setMoving(undefined)
      onRemove(index)
      return
    }
    const place = stepFrom(placeOf(point), event)
    if (!place) return
    event.preventDefault()
    setMoving({ key: point.key, place })
    announce(placeText(place))
  }
  const saveMoved = (index: number) => {
    if (!moving || moving.key !== points[index]?.key) return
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
        'relative touch-manipulation select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]',
        hasPoints && (dragged ? 'cursor-grabbing' : 'cursor-crosshair'),
        // The primary colour can't be seen around it in the dark theme.
        drop && 'outline-2 outline-ring outline-offset-2',
      )}
      style={{ aspectRatio: ratio, width: '100%' }}
      {...handlers}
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
            onClick={(event) => {
              // A screen reader can also click it, without a place.
              if (!isHeard(event)) opened.start(cross)
            }}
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
          {dragged?.isTouch && (
            // The finger hides the point.
            <Cross
              {...dragged.place}
              className="absolute inset-0"
            />
          )}
          <ul
            // biome-ignore lint/a11y/noRedundantRoles: Safari forgets that a list without bullets is one
            role="list"
            aria-label="Points"
          >
            {points.map((point, index) => {
              const place = placeOf(point)
              const isOpen = opened.index === index
              const missing = point.products.filter(isMissing).length
              const isDragged = draggedKey === point.key
              const isTarget =
                drop && 'index' in drop.target && drop.target.index === index
              const isPointedAt =
                pointedAt !== undefined && point.products.includes(pointedAt)
              return (
                <li
                  key={point.key}
                  className={cn(
                    'absolute size-0',
                    // On top, so that nothing takes the pointer from it.
                    (isOpen || isDragged || isTarget) && 'z-1',
                  )}
                  style={styleAt(place)}
                >
                  <button
                    type="button"
                    data-slot="point"
                    aria-label={`Point ${index + 1}, ${placeText(place)}: ${inList(point.products.map(nameOf))}${missing > 0 ? `. ${missing} missing` : ''}`}
                    aria-expanded={isOpen}
                    onClick={(event) => {
                      if (!isHeard(event)) opened.open(index)
                    }}
                    onKeyDown={(event) => changePoint(event, point, index)}
                    onKeyUp={() => saveMoved(index)}
                    onBlur={() => saveMoved(index)}
                    className={cn(
                      // As far as a press on it is heard, and a finger there
                      // drags it instead of scrolling the image.
                      '-translate-1/2 absolute touch-none rounded-full before:absolute before:-inset-1 before:rounded-full focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-3 pointer-coarse:before:-inset-3',
                      dragged ? 'cursor-grabbing!' : 'cursor-grab!',
                    )}
                  >
                    <PointMark
                      number={index + 1}
                      isOpen={isOpen}
                      hasMissing={missing > 0}
                      className={cn(
                        'transition-transform duration-150 ease-out motion-reduce:transition-none',
                        (isPointedAt || isTarget) &&
                          'scale-125 ring-6 ring-primary/40',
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
              <PointMark
                isOpen
                className="-translate-1/2 absolute"
              />
            </span>
          )}
          {drop && 'place' in drop.target && (
            <span
              data-slot="dropped-point"
              className="absolute z-1 size-0"
              style={styleAt(drop.target.place)}
            >
              <PointMark className="-translate-1/2 absolute" />
            </span>
          )}
          {drop && (
            <DropLabel
              drop={drop}
              picture={pictureOf(drop.id)}
            />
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
