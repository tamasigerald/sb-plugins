import type * as React from 'react'
import { PlusIcon, TriangleAlertIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'

type Props = React.ComponentProps<'span'> & {
  /** Without it, it is a new point. */
  number?: number
  /** With its card. A new one has no product yet. */
  isOpen?: boolean
  /** One of its products is missing. */
  hasMissing?: boolean
}

/** A point as it is drawn on the image, whatever is under it. */
export function PointMark({
  number,
  isOpen,
  hasMissing,
  className,
  ...props
}: Props) {
  return (
    <span
      className={cn(
        'relative grid size-7 place-items-center rounded-full border-2 font-medium text-xs tabular-nums forced-color-adjust-none',
        number === undefined && isOpen && 'border-dashed',
        isOpen
          ? 'border-primary bg-white text-primary outline-2 outline-white'
          : 'border-white bg-primary text-white outline-1 outline-black/50',
        className,
      )}
      {...props}
    >
      {number ?? <PlusIcon className="size-4" />}
      {hasMissing && (
        <span className="absolute -top-2.5 -right-2.5 grid size-5 place-items-center rounded-full border border-white bg-warning text-warning-foreground">
          <TriangleAlertIcon className="size-3" />
        </span>
      )}
    </span>
  )
}
