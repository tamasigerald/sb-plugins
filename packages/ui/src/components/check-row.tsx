import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'
import type * as React from 'react'
import { CHECK_ROW, listRow } from '#lib/list-row'

type Props = Omit<React.ComponentProps<'input'>, 'type' | 'onChange'> & {
  checked: boolean
  /** The ID of the text that says why it can't be ticked. */
  blockedBy?: string
  onCheckedChange: (isChecked: boolean) => void
  /** Such as a `ProductRow`. */
  children: React.ReactNode
}

/** A row with a box, which all of the row ticks. It goes in an `li` with `px-1`. */
function CheckRow({
  checked,
  blockedBy,
  onCheckedChange,
  children,
  ...props
}: Props) {
  return (
    <label
      className={listRow(
        false,
        cn(
          CHECK_ROW,
          // Two quick presses would select its text.
          'select-none has-focus-visible:outline-2 has-focus-visible:outline-ring has-focus-visible:-outline-offset-2',
          blockedBy &&
            'cursor-default! text-muted-foreground hover:bg-transparent active:bg-transparent [&_[data-slot=not-sold-in]]:text-muted-foreground [&_[data-slot=picture]]:opacity-50',
        ),
      )}
    >
      <span className="relative size-4.5 shrink-0">
        <input
          type="checkbox"
          checked={checked}
          // It keeps the focus, and says why.
          aria-disabled={blockedBy ? true : undefined}
          aria-describedby={blockedBy}
          onChange={(event) => onCheckedChange(event.target.checked)}
          className={cn(
            'peer block size-full cursor-[inherit] appearance-none rounded-sm border border-faint bg-background outline-none transition-[background-color,border-color] duration-150 ease-out checked:border-primary checked:bg-primary forced-colors:appearance-auto',
            blockedBy && 'border-border bg-muted',
          )}
          {...props}
        />
        <CheckIcon
          aria-hidden
          strokeWidth={3}
          className="pointer-events-none absolute inset-0 m-auto size-3.5 text-primary-foreground opacity-0 peer-checked:opacity-100 forced-colors:hidden"
        />
      </span>
      {/* The row measures itself with this, and not with the whole modal. */}
      <span className="@container min-w-0 flex-1">{children}</span>
    </label>
  )
}

export { CheckRow }
