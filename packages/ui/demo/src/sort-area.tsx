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
import type { ReactNode } from 'react'
import { type Item, labelOf } from './data'
import { drag, MOTION, prefersReducedMotion } from './sorting'

type Source = NonNullable<DragStartEvent['operation']['source']>

type Props = {
  items: Item[]
  onOrder: (ids: number[]) => void
  isVertical: boolean
  children: ReactNode
}

export function SortArea({ items, onOrder, isVertical, children }: Props) {
  const nameOf = (source: Source) => {
    const item = items.find(({ id }) => id === source.id)
    return item ? labelOf(item) : ''
  }
  const placeOf = (source: Source) =>
    `position ${isSortable(source) ? source.index + 1 : 0} of ${items.length}`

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
            dragstart: ({ operation: { source } }: DragStartEvent) =>
              source
                ? `${nameOf(source)} picked up, ${placeOf(source)}.`
                : undefined,
            dragover: ({ operation: { source } }: DragOverEvent) =>
              source ? `Now ${placeOf(source)}.` : undefined,
            dragend: ({ operation: { source }, canceled }: DragEndEvent) => {
              if (!source) return undefined
              return canceled
                ? `Cancelled. ${nameOf(source)} is back in its place.`
                : `${nameOf(source)} dropped at ${placeOf(source)}.`
            },
          },
        }),
      ]}
      onDragStart={() => {
        drag.isActive = true
      }}
      onDragEnd={(event) => {
        setTimeout(() => {
          drag.isActive = false
        })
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
