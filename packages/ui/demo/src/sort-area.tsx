import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers'
import {
  Accessibility,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  Feedback,
} from '@dnd-kit/dom'
import { move } from '@dnd-kit/helpers'
import { DragDropProvider } from '@dnd-kit/react'
import { isSortable } from '@dnd-kit/react/sortable'
import { type ReactNode, useRef } from 'react'
import { type Item, labelOf } from './data'
import { MOTION, placeIn, prefersReducedMotion } from './sorting'

type Source = NonNullable<DragStartEvent['operation']['source']>

type Props = {
  items: Item[]
  onOrder: (ids: number[]) => void
  isVertical: boolean
  children: ReactNode
}

export function SortArea({ items, onOrder, isVertical, children }: Props) {
  const announced = useRef(-1)
  const nameOf = (source: Source) => {
    const item = items.find(({ id }) => id === source.id)
    return item ? labelOf(item) : ''
  }
  const indexOf = (source: Source) => (isSortable(source) ? source.index : -1)
  const placeOf = (source: Source) => placeIn(indexOf(source) + 1, items.length)

  return (
    <DragDropProvider
      modifiers={isVertical ? [RestrictToVerticalAxis] : []}
      plugins={(defaults) => [
        ...defaults,
        Feedback.configure({
          dropAnimation: prefersReducedMotion()
            ? null
            : { duration: MOTION.settle, easing: MOTION.easing },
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
        if (event.canceled) return
        const ids = items.map(({ id }) => id)
        const next = move(ids, event)
        if (next.some((id, index) => id !== ids[index])) onOrder(next)
      }}
    >
      {children}
    </DragDropProvider>
  )
}
