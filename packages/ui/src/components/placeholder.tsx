import { cn } from 'cn'
import { Skeleton } from '#components/skeleton'
import { HANDLE, POSITION, ROW } from '#lib/sortable'

/** The widths of the names, so that they don't look like a table. */
const NAMES = ['w-44', 'w-32', 'w-52', 'w-36', 'w-48', 'w-28']

type Props = {
  /** What is loading, for a screen reader: "Getting the products…" */
  label: string
  /** As many as will come, or as many as fit on the screen. */
  rows?: number
  className?: string
}

/** The products of a `SortableList` that are loading, where they will be. */
function Placeholder({ label, rows = 8, className }: Props) {
  return (
    <div
      data-slot="placeholder"
      className={className}
    >
      <p className="sr-only">{label}</p>
      <div aria-hidden>
        {Array.from({ length: rows }, (_, index) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike, and never move.
            key={index}
            className={ROW}
          >
            <span className={HANDLE} />
            <span className={POSITION} />
            <Skeleton className="size-10 shrink-0" />
            <div className="ml-2 grid min-w-0 grid-cols-1 flex-1 gap-1.5 @sm:ml-1">
              <Skeleton
                className={cn('h-3.5 max-w-full', NAMES[index % NAMES.length])}
              />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export { Placeholder }
