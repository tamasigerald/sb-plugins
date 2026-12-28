import {
  type Ref,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import type { Outside } from 'ui/components/sortable-list'
import { Tabs, TabsList, TabsTrigger } from 'ui/components/tabs'
import { announce } from 'ui/lib/announce'
import { productOf } from 'ui/lib/item-rows'
import { cn } from 'ui/lib/utils'
import { nameOf as fileNameOf, WIDEST_EDITOR } from './image-file'
import { ImagePane } from './image-pane'
import { type KeyedLook, newKey } from './look'
import { LookList } from './look-list'
import { nameOfRow, type ProductRow } from './look-rows'
import { PointCard } from './point-card'
import { BROKEN_IMAGE, countOf, fullText, isFull } from './summary'
import { useEscape } from './use-escape'
import { useImageFile } from './use-image-file'
import type { useLook } from './use-look'
import type { OpenPoint } from './use-open-point'
import type { StageHandle } from './use-stage-drop'
import { useWidth } from './use-width'

/** Narrower, the list and the image are shown one at a time. */
const TWO_PANES = 768
/** Narrower, the card of a point has no room next to it. */
const CARD_BESIDE = 960

type Tab = 'products' | 'image'

export type LookChanges = Omit<
  ReturnType<typeof useLook>,
  'saved' | 'copies' | 'hasNotices' | 'setImage'
>

export type EditorHandle = {
  /** For the focus, when what had it is gone. */
  focus: () => void
}

type Props = {
  ref?: Ref<EditorHandle>
  look: KeyedLook
  opened: OpenPoint
  rows: ProductRow[]
  changes: LookChanges
  /** From `useOpenedAt`. */
  openedAt: number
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
  opened,
  rows,
  changes,
  openedAt,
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
  const stage = useRef<StageHandle>(null)
  const ids = useId()
  const width = useWidth(root) ?? Number.POSITIVE_INFINITY
  const isNarrow = width < TWO_PANES
  const isSheet = width < CARD_BESIDE
  const [tab, setTab] = useState<Tab>('products')
  const [pointedAt, setPointedAt] = useState<number>()

  /**
   * "Try again" goes away with the error, or with another one that it can't
   * correct, and the focus would go with it.
   */
  const hasRetried = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: it goes away when the problem changes
  useLayoutEffect(() => {
    if (!hasRetried.current) return
    hasRetried.current = false
    if (document.activeElement === document.body) listTitle.current?.focus()
  }, [problem])

  const { view, points } = look
  const file = useImageFile(
    look.image.filename,
    () => announce(BROKEN_IMAGE),
    openedAt,
    WIDEST_EDITOR,
  )
  const nameOf = (id: number) => {
    const row = rows.find((one) => one.id === id)
    return row ? nameOfRow(row) : ''
  }
  const pictureOf = (id: number) => {
    const row = rows.find((one) => one.id === id)
    return row && productOf('product', row).picture
  }
  const isMissing = (id: number) =>
    rows.find((one) => one.id === id)?.item === null

  const pointButton = (key: number | undefined) =>
    root.current
      ?.querySelectorAll<HTMLElement>('[data-slot=point]')
      .item(points.findIndex((point) => point.key === key))
  const focusCard = () => {
    cardTitle.current?.focus({ preventScroll: true })
  }
  const focusLost = () => {
    if (document.activeElement === document.body)
      image.current?.focus({ preventScroll: true })
  }
  useImperativeHandle(ref, () => ({
    focus: () => {
      const title = cardTitle.current ?? listTitle.current
      title?.focus()
      // The list isn't seen while a phone shows the image. What has the focus
      // then can be an "Undo", which goes away.
      if (document.activeElement !== title)
        image.current?.focus({ preventScroll: true })
    },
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

  /** The image, for the list or for the products of a point. */
  const outsideOf = (from?: number): Outside => ({
    onMove: (id, pointer) =>
      stage.current?.over(Number(id), pointer, from) !== undefined,
    onLeave: () => stage.current?.leave(),
    onDrop: (dropped, pointer) => {
      const id = Number(dropped)
      const target = stage.current?.over(id, pointer, from)
      if (!target || ('index' in target && target.isIn)) return
      const to = 'index' in target ? target.index : target.place
      if (from !== undefined) {
        // Its notice says it.
        flushSync(() => {
          if (typeof to === 'number') {
            changes.moveToPoint(from, id, nameOf(id), to)
            return
          }
          const place = { ...to, key: newKey() }
          changes.moveToPoint(from, id, nameOf(id), place)
          // The card goes with the last product of its point.
          if (points[from]?.products.length === 1) opened.start(place)
        })
        focusLost()
        return
      }
      if (typeof to === 'number') changes.addToPoint(to, id)
      else changes.makePoint(to, id)
      const number = (typeof to === 'number' ? to : points.length) + 1
      announce(`${nameOf(id)} added to point ${number}`)
    },
  })

  const card = hasCard && (
    <PointCard
      titleRef={cardTitle}
      number={(index ?? points.length) + 1}
      rows={rows}
      products={openPoint?.products ?? []}
      isLoading={isLoading}
      hasPrice={hasPrice}
      isSheet={isSheet}
      fullText={isAtLimit ? fullText(count, max ?? 0) : undefined}
      outside={index === undefined ? undefined : outsideOf(index)}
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
            '@container flex min-w-0 flex-col short:overflow-y-auto',
            isNarrow ? 'flex-1' : 'w-100 shrink-0 border-r',
            // No row stops under the limit, which sticks to the bottom.
            isAtLimit && problem && 'short:scroll-pb-16',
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
            outside={isNarrow || view === 'list' ? undefined : outsideOf()}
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
            isSheet={isSheet}
            imageRef={image}
            dropRef={stage}
            label={`Image of the look, ${fileNameOf(look.image.filename) ?? 'without a name'}`}
            opened={open}
            pointedAt={pointedAt}
            nameOf={nameOf}
            pictureOf={pictureOf}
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
