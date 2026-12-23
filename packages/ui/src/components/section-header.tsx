import { cn } from 'cn'
import { Skeleton } from '#components/skeleton'

type Props = {
  /** Without it, the section is still loading. */
  title?: string
  /** What is inside: "10 products, 3 new, 1 missing". */
  summary?: string
  className?: string
}

/** The line above a `SortableList`, or above its `Placeholder`. */
function SectionHeader({ title, summary, className }: Props) {
  return (
    <div
      data-slot="section-header"
      aria-hidden={title ? undefined : true}
      className={cn(
        // The summary goes under a name that leaves no room for it. Two lines fit
        // in the same height, so nothing moves when the section has loaded.
        'flex h-10 shrink-0 flex-wrap items-center gap-x-2 border-b bg-accent px-4 @3xl:px-6',
        className,
      )}
    >
      {title ? (
        <>
          <h3 className="truncate font-medium">{title}</h3>
          <span className="truncate text-muted-foreground text-xs tabular-nums">
            {summary}
          </span>
        </>
      ) : (
        <Skeleton className="h-3.5 w-24" />
      )}
    </div>
  )
}

export { SectionHeader }
