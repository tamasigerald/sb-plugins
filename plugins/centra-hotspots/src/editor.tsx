import {
  type Ref,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { Tabs, TabsList, TabsTrigger } from 'ui/components/tabs'
import { announce } from 'ui/lib/announce'
import { cn } from 'ui/lib/utils'
import { nameOf as fileNameOf, WIDEST_EDITOR } from './image-file'
import { ImagePane } from './image-pane'
import type { Look } from './look'
import { LookList } from './look-list'
import { nameOfRow, type ProductRow } from './look-rows'
import { PointCard } from './point-card'
import { BROKEN_IMAGE, countOf, fullText, isFull } from './summary'
import { useEscape } from './use-escape'
import { useImageFile } from './use-image-file'
import type { useLook } from './use-look'
import type { OpenPoint } from './use-open-point'
import { useWidth } from './use-width'

/** Narrower, the list and the image are shown one at a time. */
const TWO_PANES = 768
/** Narrower, the card of a point has no room next to it. */
const CARD_BESIDE = 960

type Tab = 'products' | 'image'

export type LookChanges = Omit<
  ReturnType<typeof useLook>,
  'saved' | 'hasNotices' | 'setImage'
>

export type EditorHandle = {
  /** For the focus, when what had it is gone. */
  focus: () => void
}

type Props = {
  ref?: Ref<EditorHandle>
  look: Look
  keys: number[]
  opened: OpenPoint
  rows: ProductRow[]
  changes: LookChanges
  /** Whether the installer chose the view. */
  isViewFixed: boolean
  max?: number
  hasPrice: boolean
  isLoading: boolean
  problem?: string
  onRetry?: () => void
  /** Something else is over it, such as the picker. */
  isCovered: boolean
  /** Opens the picker, for the look or for the open point. */
  onPick: (target: 'look' | 'point') => void
}

/** The products of the look next to its image. */
export function Editor({
  ref,
  look,
  keys,
  opened,
  rows,
  changes,
  isViewFixed,
  max,
  hasPrice,
  isLoading,
  problem,
  onRetry,
  isCovered,
  onPick,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const listTitle = useRef<HTMLHeadingElement>(null)
  const cardTitle = useRef<HTMLHeadingElement>(null)
  const image = useRef<HTMLDivElement>(null)
  const ids = useId()
  const width = useWidth(root) ?? Number.POSITIVE_INFINITY
  const isNarrow = width < TWO_PANES
  const [tab, setTab] = useState<Tab>('products')
  const [pointedAt, setPointedAt] = useState<number>()

  /** "Try again" goes away with the error, and the focus would go with it. */
  const hasRetried = useRef(false)
  useLayoutEffect(() => {
    if (problem || !hasRetried.current) return
    hasRetried.current = false
    if (document.activeElement === document.body) listTitle.current?.focus()
  }, [problem])

  const { view, points } = look
  const file = useImageFile(
    look.image.filename,
    () => announce(BROKEN_IMAGE),
    WIDEST_EDITOR,
  )
  const nameOf = (id: number) => {
    const row = rows.find((one) => one.id === id)
    return row ? nameOfRow(row) : ''
  }
  const isMissing = (id: number) =>
    rows.find((one) => one.id === id)?.item === null

  const pointButton = (key: number | undefined) =>
    root.current
      ?.querySelectorAll<HTMLElement>('[data-slot=point]')
      .item(key === undefined ? -1 : keys.indexOf(key))
  const focusCard = () => {
    cardTitle.current?.focus({ preventScroll: true })
  }
  const focusLost = () => {
    if (document.activeElement === document.body)
      image.current?.focus({ preventScroll: true })
  }
  useImperativeHandle(ref, () => ({
    focus: () => (cardTitle.current ?? listTitle.current)?.focus(),
  }))

  const hasCard =
    view === 'points' && (opened.key ?? opened.draft) !== undefined
  const open: OpenPoint = {
    ...opened,
    open: (index) => {
      flushSync(() => {
        opened.open(index)
        setTab('image')
      })
      focusCard()
    },
    start: (place) => {
      flushSync(() => opened.start(place))
      focusCard()
    },
    close: () => {
      const { key } = opened
      flushSync(opened.close)
      ;(pointButton(key) ?? image.current)?.focus({ preventScroll: true })
    },
  }
  useEscape(hasCard && !isCovered, open.close)

  const removePoint = (index: number) => {
    flushSync(() => changes.removePoint(index))
    focusLost()
  }
  const { index, draft } = opened
  const openPoint = index === undefined ? undefined : points[index]
  const count = look.products.length
  const missing = rows.filter(({ item }) => item === null).length
  const isAtLimit = isFull(count, max)

  const card = hasCard && (
    <PointCard
      titleRef={cardTitle}
      number={(index ?? points.length) + 1}
      rows={rows}
      products={openPoint?.products ?? []}
      isLoading={isLoading}
      hasPrice={hasPrice}
      fullText={isAtLimit ? fullText(count, max ?? 0) : undefined}
      onAdd={(id) => {
        if (index !== undefined) changes.addToPoint(index, id)
        else if (draft) changes.makePoint(draft, id)
      }}
      onAddFromCentra={() => onPick('point')}
      onRemove={(id, name) => {
        if (index === undefined) return
        flushSync(() => changes.removeFromPoint(index, id, name))
        focusLost()
      }}
      onReorder={(ids) =>
        index !== undefined && changes.reorderPoint(index, ids)
      }
      onDelete={() => (index === undefined ? open.close() : removePoint(index))}
      onClose={open.close}
    />
  )

  /** A tab, where only one pane fits. */
  const panelOf = (name: Tab) => ({
    id: `${ids}-${name}`,
    role: isNarrow ? 'tabpanel' : undefined,
    'aria-labelledby': isNarrow ? `${ids}-${name}-tab` : undefined,
    hidden: isNarrow && tab !== name,
  })

  return (
    <div
      ref={root}
      inert={isCovered}
      className={cn(
        'flex min-w-0 flex-1 flex-col',
        // Not hidden: the list and the image keep their place and their sizes.
        isCovered && 'invisible absolute inset-0',
      )}
    >
      {isNarrow && (
        <Tabs
          value={tab}
          onValueChange={(next: Tab) => {
            if (hasCard && next !== 'image') opened.close()
            setTab(next)
          }}
          className="shrink-0"
        >
          <TabsList
            aria-label="Parts of the look"
            className="px-4"
          >
            {(['products', 'image'] as const).map((name) => (
              <TabsTrigger
                key={name}
                id={`${ids}-${name}-tab`}
                value={name}
                aria-controls={`${ids}-${name}`}
              >
                {name === 'products' ? 'Products' : 'Image'}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      <div className="flex min-h-0 flex-1">
        <div
          {...panelOf('products')}
          className={cn(
            '@container flex min-w-0 flex-col',
            isNarrow ? 'flex-1' : 'w-100 shrink-0 border-r',
          )}
        >
          <LookList
            titleRef={listTitle}
            view={view}
            rows={rows}
            count={countOf(look, { missing, max })}
            problem={problem}
            onRetry={
              onRetry &&
              (() => {
                hasRetried.current = true
                onRetry()
              })
            }
            isLoading={isLoading}
            hasPrice={hasPrice}
            isFull={isAtLimit}
            open={hasCard ? index : undefined}
            onAdd={() => onPick('look')}
            onRemove={(id, name) => {
              flushSync(() => changes.remove(id, name))
              if (document.activeElement === document.body)
                listTitle.current?.focus()
            }}
            onReorder={changes.reorder}
            onOpen={open.open}
            onPointAt={setPointedAt}
          />
        </div>
        <div
          {...panelOf('image')}
          className="flex min-w-0 flex-1"
        >
          <ImagePane
            look={look}
            file={file}
            onView={
              isViewFixed
                ? undefined
                : (next) => {
                    opened.close()
                    changes.setView(next)
                  }
            }
            canDrag={!isNarrow}
            isSheet={width < CARD_BESIDE}
            imageRef={image}
            label={`Image of the look, ${fileNameOf(look.image.filename) ?? 'without a name'}`}
            keys={keys}
            opened={open}
            pointedAt={pointedAt}
            nameOf={nameOf}
            isMissing={isMissing}
            onMove={changes.movePoint}
            onRemove={removePoint}
            card={card}
          />
        </div>
      </div>
    </div>
  )
}
