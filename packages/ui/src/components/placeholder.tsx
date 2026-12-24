import { cn } from 'cn'
import { Skeleton } from '#components/skeleton'
import { GRID, HANDLE, POSITION, ROW } from '#lib/sortable'

/** The widths of the names, so that they don't look like a table. */
const NAMES = ['w-44', 'w-32', 'w-52', 'w-36', 'w-48', 'w-28']

type Props = {
  /** What is loading, for a screen reader: "Getting the products…" */
  label: string
  /** As many as will come, or as many as fit on the screen. */
  count: number
  /** As in the `SortableList` that takes its place. */
  layout?: 'rows' | 'grid'
  /** Whether the products come with their price, which can have its own line. */
  hasPrice?: boolean
  className?: string
}

/** The lines of a `ProductRow`, with their heights. */
function LoadingRow({ index, hasPrice }: { index: number; hasPrice: boolean }) {
  return (
    <div className={ROW}>
      <span className={HANDLE} />
      <span className={POSITION} />
      <Skeleton className="size-10 shrink-0" />
      <div className="ml-2 min-w-0 flex-1 *:flex *:items-center @max-xs:ml-1 @sm:ml-1">
        <div className="h-5">
          <Skeleton
            className={cn('h-3.5 max-w-full', NAMES[index % NAMES.length])}
          />
        </div>
        <div className="h-4">
          <Skeleton className="h-3 w-24" />
        </div>
        {hasPrice && (
          <div className="mt-1 h-5 @sm:hidden!">
            <Skeleton className="h-3.5 w-16" />
          </div>
        )}
      </div>
    </div>
  )
}

/** The lines of a `ProductCard`, with their heights. */
function LoadingCard({ hasPrice }: { hasPrice: boolean }) {
  return (
    <div>
      <Skeleton className="aspect-square w-full rounded-lg" />
      <div className="grid gap-0.5 px-1.5 py-2 *:flex *:items-center">
        <div className="h-5">
          <Skeleton className="h-3.5 w-4/5" />
        </div>
        <div className="h-4">
          <Skeleton className="h-3 w-1/2" />
        </div>
        {hasPrice && (
          <div className="h-4">
            <Skeleton className="h-3 w-1/3" />
          </div>
        )}
      </div>
    </div>
  )
}

/** The products of a `SortableList` that are loading, where they will be. */
function Placeholder({
  label,
  count,
  layout = 'rows',
  hasPrice = true,
  className,
}: Props) {
  const indexes = Array.from({ length: count }, (_, index) => index)
  return (
    <div
      data-slot="placeholder"
      className={className}
    >
      <p className="sr-only">{label}</p>
      <div
        aria-hidden
        className={layout === 'grid' ? GRID : undefined}
      >
        {indexes.map((index) =>
          layout === 'grid' ? (
            <LoadingCard
              key={index}
              hasPrice={hasPrice}
            />
          ) : (
            <LoadingRow
              key={index}
              index={index}
              hasPrice={hasPrice}
            />
          ),
        )}
      </div>
    </div>
  )
}

export { Placeholder }
