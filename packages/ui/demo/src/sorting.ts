import { useSortable } from '@dnd-kit/react/sortable'

/** The values of DESIGN.md. */
export const MOTION = {
  settle: 220,
  makeRoom: 260,
  easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
}

export const placeIn = (position: number, total: number) =>
  `position ${position} of ${total}`

export const prefersReducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches

export function useSortableItem(id: number, index: number) {
  const { ref, handleRef, isDragging, sortable } = useSortable({
    id,
    index,
    transition: prefersReducedMotion()
      ? null
      : { duration: MOTION.makeRoom, easing: MOTION.easing, idle: true },
  })
  // The number follows the drag: it is where the item would land now.
  return { ref, handleRef, isDragging, position: sortable.index + 1 }
}
