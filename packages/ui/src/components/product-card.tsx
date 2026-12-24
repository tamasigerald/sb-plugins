import { cn } from 'cn'
import type * as React from 'react'
import {
  MissingMark,
  MissingReason,
  NewMark,
  NotSoldIn,
} from '#components/marks'
import { Picture } from '#components/picture'
import type { ProductRow } from '#components/product-row'
import { SortablePosition } from '#components/sortable-list'
import { placeIn, useSortableItem } from '#lib/sortable'

type Props = Pick<
  React.ComponentProps<typeof ProductRow>,
  'name' | 'detail' | 'picture' | 'price' | 'mark' | 'notSoldIn' | 'children'
>

/** One product of a `SortableList` with the layout `grid`. The whole card is its handle. */
function ProductCard({
  name,
  detail,
  picture,
  price,
  mark,
  notSoldIn = [],
  children,
}: Props) {
  const { handleRef, isDragging, position, total } = useSortableItem()
  const isMissing = mark === 'missing'
  return (
    <>
      <button
        ref={handleRef}
        type="button"
        data-slot="product-card"
        className={cn(
          'flex flex-1 select-none flex-col rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
          isDragging ? 'cursor-grabbing!' : 'cursor-grab!',
        )}
      >
        {/* No label: the name has to have the text that is seen. */}
        <span className="sr-only">Move </span>
        <span className="relative block w-full">
          <Picture
            src={picture}
            className="aspect-square h-auto w-full rounded-lg"
          />
          <span className="absolute top-2 right-2 flex">
            {mark === 'new' && <NewMark />}
          </span>{' '}
          <span className="absolute inset-x-2 bottom-2 flex">
            {isMissing && <MissingMark />}
          </span>
        </span>{' '}
        <span className="grid w-full gap-0.5 px-1.5 py-2 wrap-anywhere">
          {/* The spaces separate the texts in the name that a screen reader reads. */}
          <span className="line-clamp-2">{name}</span>{' '}
          <span
            className={cn(
              'text-pretty text-muted-foreground text-xs tabular-nums',
              !isMissing && 'line-clamp-3',
            )}
          >
            {isMissing ? <MissingReason /> : detail}
          </span>{' '}
          {price && (
            <span className="text-muted-foreground text-xs tabular-nums">
              {price}
            </span>
          )}{' '}
          <NotSoldIn markets={notSoldIn} />
        </span>
        <span className="sr-only">, {placeIn(position, total)}</span>
      </button>
      <SortablePosition className="absolute top-2 left-2 h-7 w-9 rounded-lg bg-background font-medium text-foreground text-xs *:border-input pointer-coarse:size-11" />
      {children && <div className="grid px-1.5 pb-1.5">{children}</div>}
    </>
  )
}

export { ProductCard }
