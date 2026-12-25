import { cn } from 'cn'

/** A `CheckRow`, also while it loads. */
export const CHECK_ROW = 'flex min-h-14 items-center gap-3 py-1.5'

/** What is pressed in a list of a `ListPane`. Its focus line is inside. */
export const listRow = (isOn = false, className?: string) =>
  cn(
    'w-full rounded-lg px-3 text-left transition-[background-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2',
    isOn
      ? 'bg-muted forced-colors:outline-2 forced-colors:-outline-offset-2'
      : 'hover:bg-accent active:bg-muted',
    className,
  )
