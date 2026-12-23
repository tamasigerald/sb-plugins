import type { Ref } from 'react'
import { QaMark } from '#components/marks'
import { ChevronRightIcon, LayersIcon, TriangleAlertIcon } from '#lib/icons'
import { cn } from '#lib/utils'
import { plural } from './data'
import { useDemo } from './demo-context'
import { FIELD_ERRORS } from './states'

/** The whole field is one button. Its height is the same with an error. */
export function Field({ ref }: { ref?: Ref<HTMLButtonElement> }) {
  const { orders, states, openModal, retry } = useDemo()
  const count = Object.keys(orders).length
  const error =
    states.field === 'ready' || states.field === 'empty'
      ? null
      : FIELD_ERRORS[states.field]
  const help = count
    ? 'Open to change them or add more'
    : 'Choose which products shoppers see first'

  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={error ? retry : () => openModal()}
        className="flex min-h-[86px] w-full items-center gap-3 rounded-lg border border-input bg-background py-2 pr-2 pl-3 text-left transition-[border-color] duration-150 hover:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span
          aria-hidden
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-md [&_svg]:size-4',
            error
              ? 'bg-alert-error text-destructive'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {error ? <TriangleAlertIcon /> : <LayersIcon />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-medium tabular-nums">
            {count ? plural(count, 'custom order') : 'Order the first bundle'}
            {states.qa && <QaMark />}
          </span>
          <span
            className={cn(
              'block text-pretty text-xs/4',
              error ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {error ?? help}
          </span>
        </span>
        {error ? (
          <span className="shrink-0 pr-1 font-medium text-primary-ink text-xs">
            Try again
          </span>
        ) : (
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0 text-faint"
          />
        )}
      </button>
      {/* A screen reader doesn't follow what changes inside a button. */}
      <p
        aria-live="polite"
        className="sr-only"
      >
        {error}
      </p>
    </>
  )
}
