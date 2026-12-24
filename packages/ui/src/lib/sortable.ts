import { createContext, use } from 'react'

export type Id = number | string

/** The values of DESIGN.md. With reduced motion, the drag library skips them. */
export const MOTION = {
  settle: 220,
  makeRoom: 260,
  easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
}

/** A row of a `SortableList`, also while it loads. */
export const ROW =
  'flex min-h-14 items-center gap-1 border-b py-1.5 pr-4 pl-1 @max-xs:gap-x-0.5 @sm:gap-2 @3xl:pr-6 @3xl:pl-3'
/** The class of a `SortableList` with the layout `grid`, also while it loads. */
export const GRID =
  'grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3 px-4 py-4 @3xl:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] @3xl:px-6'
export const HANDLE = 'h-10 w-8 shrink-0 pointer-coarse:size-11'
export const POSITION = 'h-8 w-10 shrink-0 pointer-coarse:size-11'

export const placeIn = (position: number, total: number) =>
  `position ${position} of ${total}`

export type SortableItemState = {
  label: string
  /** Counted from 1. While something is dragged, it is where this would land. */
  position: number
  total: number
  isDragging: boolean
  /** The element that starts the drag. */
  handleRef: (element: Element | null) => void
  /** Moves the item to a position, counted from 1. */
  moveTo: (position: number) => void
}

export const SortableItemContext = createContext<SortableItemState | null>(null)

/** The item around, for a handle or a position of your own. */
export const useSortableItem = () => {
  const item = use(SortableItemContext)
  if (!item) throw new Error('useSortableItem needs a SortableList around it')
  return item
}
