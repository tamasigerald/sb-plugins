import { type ReactNode, useRef, useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from 'ui/components/toggle-group'
import { MapPinIcon, Rows3Icon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import { ImageStage } from './image-stage'
import type { KeyedLook, View } from './look'
import { imageTextOf } from './summary'
import { useCardPlace } from './use-card-place'
import type { ImageFile } from './use-image-file'

/** Of an image whose address doesn't say its size. */
const USUAL_RATIO = 4 / 3
/** From here, an image is very wide, and scrolls to keep its height. */
const WIDE_RATIO = 2
const LOWEST = { usual: 140, wide: 200 }

type Props = Omit<
  React.ComponentProps<typeof ImageStage>,
  | 'ratio'
  | 'hasPoints'
  | 'points'
  | 'ref'
  | 'pane'
  | 'scroller'
  | 'cardRef'
  | 'onDrag'
> & {
  look: KeyedLook
  file: ImageFile
  /** Not when the installer fixed the view. */
  onView?: (view: View) => void
  /** Whether a product can be dragged to the image. */
  canDrag: boolean
  /** Whether the card is a sheet over the lower part of the image. */
  isSheet: boolean
  /** Of the open point. */
  card?: ReactNode
}

/** The image of the look, the switch of its view, and the card of a point. */
export function ImagePane({
  look,
  file,
  onView,
  canDrag,
  isSheet,
  card,
  opened,
  ...props
}: Props) {
  const pane = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  /** The key of the point that the pointer is moving. */
  const [dragged, setDragged] = useState<number>()
  const { view, points } = look
  const ratio = file.ratio ?? file.expectedRatio ?? USUAL_RATIO
  const lowest = ratio > WIDE_RATIO ? LOWEST.wide : LOWEST.usual

  const place = opened.index === undefined ? opened.draft : points[opened.index]
  const { beside, shift } = useCardPlace({ pane, header, stage }, place)
  const { title, text, isWrong } = imageTextOf(look, {
    points: points.length + (opened.draft ? 1 : 0),
    isBroken: file.isBroken,
    canDrag,
  })

  return (
    <div
      ref={pane}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-clip bg-accent"
    >
      <div
        className="relative flex min-h-0 flex-1 flex-col short:overflow-y-auto transition-transform duration-220 ease-settle motion-reduce:transition-none"
        style={
          card && isSheet ? { transform: `translateY(${shift}px)` } : undefined
        }
      >
        <div
          ref={header}
          // Narrower than 320 px, the text has a line of its own, and a title next
          // to the switch has room for two, so that it is as high in both views.
          className="flex min-h-19 shrink-0 @max-xs:flex-wrap @max-xs:content-center items-center gap-x-3 gap-y-1 border-b bg-background px-4 py-2 @3xl:px-6 @3xl:pointer-coarse:min-h-22"
        >
          <div className="@max-xs:contents min-w-0 flex-1">
            <h2
              className={cn(
                'flex-1 font-medium text-base',
                onView && '@max-xs:flex @max-xs:min-h-12 @max-xs:items-center',
              )}
            >
              {title}
            </h2>
            <p
              className={cn(
                'text-pretty text-muted-foreground text-xs tabular-nums @max-xs:order-last @max-xs:basis-full',
                isWrong && 'text-destructive',
              )}
            >
              {text}
            </p>
          </div>
          {onView && (
            <ToggleGroup
              aria-label="The store shows"
              className="shrink-0"
              value={[view]}
              onValueChange={([next]) => next && onView(next as View)}
            >
              <ToggleGroupItem value="list">
                <Rows3Icon aria-hidden />
                List
              </ToggleGroupItem>
              <ToggleGroupItem value="points">
                <MapPinIcon aria-hidden />
                Points
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
        <div className="min-h-0 flex-1 [--pad:12px] [container-type:size] @3xl:[--pad:24px] short:h-[max(100%,224px)] short:flex-none short:[--pad:12px]!">
          <div
            ref={scroller}
            className="fade-ends relative size-full overflow-auto"
          >
            <div className="grid min-h-full w-max min-w-full place-items-center p-(--pad)">
              <div
                // As big as it fits, and never lower than where a point can be
                // pressed. Its size is known before the image is there.
                style={{
                  width: `max(${lowest * ratio}px, min(100cqw - 2 * var(--pad), (100cqh - 2 * var(--pad)) * ${ratio}))`,
                }}
              >
                <ImageStage
                  ref={stage}
                  file={file}
                  ratio={ratio}
                  hasPoints={view === 'points'}
                  points={points}
                  opened={opened}
                  pane={pane}
                  scroller={scroller}
                  cardRef={cardRef}
                  onDrag={setDragged}
                  {...props}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      {card &&
        (isSheet ? (
          <div
            ref={cardRef}
            className="absolute inset-x-0 bottom-0 flex h-[62%] short:h-full flex-col overflow-clip rounded-t-lg bg-background shadow-menu transition-transform duration-220 ease-settle motion-reduce:transition-none starting:translate-y-full"
          >
            {card}
          </div>
        ) : (
          <div
            className={cn(
              'pointer-events-none absolute flex w-80 flex-col',
              // It is next to its point, and doesn't cover where that goes.
              dragged !== undefined && dragged === opened.key && 'opacity-0',
            )}
            style={{
              left: beside?.left,
              top: beside?.top,
              bottom: beside?.bottom,
            }}
          >
            <div style={{ flexGrow: beside?.before ?? 0 }} />
            <div
              ref={cardRef}
              className="pointer-events-auto flex min-h-0 flex-col overflow-clip rounded-lg bg-background shadow-menu"
            >
              {card}
            </div>
            <div style={{ flexGrow: 1 - (beside?.before ?? 0) }} />
          </div>
        ))}
    </div>
  )
}
