import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers'
import {
  Accessibility,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  Feedback,
  PointerActivationConstraints,
  PointerSensor,
  type Sensors,
} from '@dnd-kit/dom'
import { move } from '@dnd-kit/helpers'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { cn } from 'cn'
import { GripVerticalIcon } from 'lucide-react'
import type * as React from 'react'
import {
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { announce } from '#lib/announce'
import {
  HANDLE,
  type Id,
  MOTION,
  POSITION,
  placeIn,
  ROW,
  SortableItemContext,
  useSortableItem,
} from '#lib/sortable'

type Source = NonNullable<DragStartEvent['operation']['source']>
type Layout = 'rows' | 'grid'

/** On every handle, also one that a plugin made, so that it can be found. */
const HANDLE_ATTRIBUTE = 'data-sortable-handle'

/**
 * A finger that moves over a card scrolls, so it has to hold the card first.
 * Over a handle with `touch-action: none` it can only drag, so it doesn't wait.
 */
const sensors = (defaults: Sensors): Sensors => [
  ...defaults.filter((sensor) => sensor !== PointerSensor),
  PointerSensor.configure({
    activationConstraints: (event, source) => {
      const { activationConstraints: usual } = PointerSensor.defaults
      const constraints =
        typeof usual === 'function' ? usual(event, source) : usual
      const isOnlyForDragging =
        event.pointerType === 'touch' &&
        source.handle &&
        getComputedStyle(source.handle).touchAction === 'none'
      if (!constraints || !isOnlyForDragging) return constraints
      return [
        ...constraints,
        new PointerActivationConstraints.Distance({ value: 5 }),
      ]
    },
  }),
]

type SortableListProps<Item extends { id: Id }> = Omit<
  React.ComponentProps<'ol'>,
  'children'
> & {
  items: Item[]
  /** The name that a screen reader says, such as "Alder chair, Oat". */
  labelOf: (item: Item) => string
  onReorder: (ids: Item['id'][]) => void
  layout?: Layout
  /** What goes in each item: a handle, a position and the item itself. */
  children: (item: Item) => ReactNode
}

/** A list that is ordered with the pointer, a finger, the keyboard or a number. */
function SortableList<Item extends { id: Id }>({
  items,
  labelOf,
  onReorder,
  layout = 'rows',
  children,
  ...props
}: SortableListProps<Item>) {
  const list = useRef<HTMLOListElement>(null)
  const announced = useRef(-1)
  const ids = items.map(({ id }) => id)

  // A button that removes its own item takes the focus away with it. The item
  // that comes in its place gets it, so the keyboard doesn't start again.
  // An item that moves itself, by its number, stays where it can be seen.
  const focused = useRef<{ id?: string; index: number; isMoved?: boolean }>({
    index: -1,
  })
  useLayoutEffect(() => {
    const { id, index, isMoved } = focused.current
    if (index < 0) return
    const now = items.findIndex((item) => String(item.id) === id)
    focused.current = { id, index: now }
    if (isMoved) {
      list.current?.children[now]?.scrollIntoView({ block: 'nearest' })
    }
    if (now >= 0) return
    if (document.activeElement !== document.body) return
    list.current?.children[Math.min(index, items.length - 1)]
      ?.querySelector<HTMLElement>(`[${HANDLE_ATTRIBUTE}]`)
      ?.focus()
  }, [items])

  // The drag library keeps the announcements of the first render, so they read
  // from here what is there now.
  const latest = useRef({ items, labelOf })
  useLayoutEffect(() => {
    latest.current = { items, labelOf }
  }, [items, labelOf])
  const nameOf = (source: Source) => {
    const { items, labelOf } = latest.current
    const item = items.find(({ id }) => id === source.id)
    return item ? labelOf(item) : ''
  }
  const indexOf = (source: Source) => (isSortable(source) ? source.index : -1)
  const placeOf = (source: Source) =>
    placeIn(indexOf(source) + 1, latest.current.items.length)

  const moveTo = (item: Item, position: number) => {
    const to = Math.max(1, Math.min(items.length, position)) - 1
    if (ids[to] === item.id) return
    // Forgotten when the focus leaves, so going to another field scrolls nothing.
    focused.current.isMoved = true
    onReorder(ids.filter((id) => id !== item.id).toSpliced(to, 0, item.id))
    announce(`${labelOf(item)} moved to ${placeIn(to + 1, items.length)}`)
  }

  return (
    <DragDropProvider
      sensors={sensors}
      modifiers={layout === 'rows' ? [RestrictToVerticalAxis] : []}
      plugins={(defaults) => [
        ...defaults,
        Feedback.configure({
          dropAnimation: { duration: MOTION.settle, easing: MOTION.easing },
        }),
        Accessibility.configure({
          debounce: 150,
          screenReaderInstructions: {
            draggable:
              'Press space to pick up. Move with the arrow keys, drop with space, cancel with escape.',
          },
          announcements: {
            dragstart: ({ operation: { source } }: DragStartEvent) => {
              if (!source) return undefined
              announced.current = indexOf(source)
              return `${nameOf(source)} picked up, ${placeOf(source)}.`
            },
            // The first one comes before any move, and would replace "picked up".
            dragover: ({ operation: { source } }: DragOverEvent) => {
              if (!source || indexOf(source) === announced.current) {
                return undefined
              }
              announced.current = indexOf(source)
              return `Now ${placeOf(source)}.`
            },
            // Short: the focus goes back to the handle, which interrupts this
            // and says the name and the position.
            dragend: ({ operation: { source }, canceled }: DragEndEvent) => {
              if (!source) return undefined
              return canceled
                ? 'Cancelled. It is back in its place.'
                : `Dropped at ${placeOf(source)}.`
            },
          },
        }),
      ]}
      onDragEnd={(event) => {
        // The same order, when the drag is cancelled.
        const next = move(ids, event)
        if (next.some((id, index) => id !== ids[index])) onReorder(next)
      }}
    >
      <ol
        data-slot="sortable-list"
        ref={list}
        {...props}
        onFocus={(event) => {
          props.onFocus?.(event)
          const item = event.target.closest('[data-slot="sortable-item"]')
          const index = [...event.currentTarget.children].indexOf(
            item as Element,
          )
          focused.current = { id: String(items[index]?.id), index }
        }}
        onBlur={(event) => {
          props.onBlur?.(event)
          focused.current = { index: -1 }
        }}
      >
        {items.map((item, index) => (
          <SortableItem
            key={item.id}
            id={item.id}
            index={index}
            total={items.length}
            label={labelOf(item)}
            layout={layout}
            moveTo={(position) => moveTo(item, position)}
          >
            {children(item)}
          </SortableItem>
        ))}
      </ol>
    </DragDropProvider>
  )
}

type SortableItemProps = {
  id: Id
  index: number
  total: number
  label: string
  layout: Layout
  moveTo: (position: number) => void
  children: ReactNode
}

function SortableItem({
  id,
  index,
  total,
  label,
  layout,
  moveTo,
  children,
}: SortableItemProps) {
  const {
    ref,
    handleRef: dragFrom,
    isDragging,
    sortable,
  } = useSortable({
    id,
    index,
    transition: {
      duration: MOTION.makeRoom,
      easing: MOTION.easing,
      idle: true,
    },
  })
  const handleRef = useCallback(
    (element: Element | null) => {
      element?.setAttribute(HANDLE_ATTRIBUTE, '')
      dragFrom(element)
    },
    [dragFrom],
  )
  return (
    <SortableItemContext
      value={{
        label,
        position: sortable.index + 1,
        total,
        isDragging,
        handleRef,
        moveTo,
      }}
    >
      <li
        ref={ref}
        data-slot="sortable-item"
        className={cn(
          // Without the menu that iOS opens for a held picture, which ends the drag.
          'bg-background [-webkit-touch-callout:none]',
          layout === 'rows' ? ROW : 'relative flex flex-col rounded-lg',
          // In the dark theme nobody sees the shadow.
          isDragging &&
            'rounded-lg border-transparent shadow-lift dark:outline dark:outline-border',
        )}
      >
        {children}
      </li>
    </SortableItemContext>
  )
}

/** Its name ends with the position, which is what is heard after a drop. */
function SortableHandle({
  className,
  ...props
}: Omit<React.ComponentProps<'button'>, 'ref' | 'type'>) {
  const { label, position, total, isDragging, handleRef } = useSortableItem()
  return (
    <button
      ref={handleRef}
      type="button"
      data-slot="sortable-handle"
      aria-label={`Move ${label}, ${placeIn(position, total)}`}
      className={cn(
        HANDLE,
        'grid touch-none select-none place-items-center rounded-lg text-faint transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        isDragging ? 'cursor-grabbing!' : 'cursor-grab!',
        className,
      )}
      {...props}
    >
      <GripVerticalIcon className="size-4" />
    </button>
  )
}

/** The number of an item is also a field: type where it goes. */
function SortablePosition({ className }: { className?: string }) {
  const { label, position, moveTo } = useSortableItem()
  const [typed, setTyped] = useState<string | null>(null)
  const commit = () => {
    if (typed) moveTo(Number(typed))
    setTyped(null)
  }
  return (
    <form
      data-slot="sortable-position"
      className={cn(POSITION, 'text-muted-foreground', className)}
      onSubmit={(event) => {
        event.preventDefault()
        commit()
      }}
    >
      <input
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Position of ${label}`}
        value={typed ?? position}
        onFocus={(event) => event.target.select()}
        onChange={(event) =>
          setTyped(event.target.value.replace(/\D/g, '').slice(0, 4))
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || typed === null) return
          event.preventDefault()
          setTyped(null)
        }}
        className="size-full rounded-lg border border-transparent bg-transparent text-center tabular-nums transition-[border-color] duration-150 hover:border-input focus:text-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring pointer-coarse:text-base"
      />
    </form>
  )
}

export { SortableHandle, SortableList, SortablePosition }
