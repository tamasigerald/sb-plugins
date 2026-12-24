import { cn } from 'cn'
import { SearchIcon, XIcon } from 'lucide-react'
import type * as React from 'react'
import { useRef } from 'react'
import { Button } from '#components/button'
import { Input } from '#components/input'

type Props = Omit<
  React.ComponentProps<'input'>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> & {
  /** Its name, also shown while it is empty: "Search bundles". */
  label: string
  value: string
  onValueChange: (value: string) => void
}

/** Escape clears it. When it is already empty, Escape closes the modal. */
function Search({ label, value, onValueChange, className, ...props }: Props) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={box}
      data-slot="search"
      className={cn('relative min-w-0 flex-1', className)}
    >
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        spellCheck={false}
        data-1p-ignore
        // The room for the button only while it is there, or it cuts the label.
        className={cn(
          'pr-3 pl-9 [&::-webkit-search-cancel-button]:hidden',
          value && 'pr-9 pointer-coarse:pr-11',
        )}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !value) return
          event.preventDefault()
          onValueChange('')
        }}
        {...props}
      />
      {value && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="Clear the search"
          className="absolute top-1/2 right-1 size-7 -translate-y-1/2 pointer-coarse:right-0"
          onClick={() => {
            onValueChange('')
            box.current?.querySelector('input')?.focus()
          }}
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}

export { Search }
