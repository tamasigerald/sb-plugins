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
        'flex h-10 shrink-0 items-center gap-2 border-b bg-accent px-4 @3xl:px-6',
        className,
      )}
    >
      {title ? (
        <>
          <h3 className="truncate font-medium">{title}</h3>
          <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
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
