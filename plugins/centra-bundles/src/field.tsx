import type { ReactNode, Ref } from 'react'
import { QaMark } from 'ui/components/marks'
import { ChevronRightIcon, LayersIcon, TriangleAlertIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'

const BOX =
  'flex min-h-[86px] w-full items-center gap-2 rounded-lg border border-input bg-background pr-2 pl-3 text-left @min-[290px]:gap-3'

/**
 * In a narrow column, the QA mark and "Try again" don't fit next to the count.
 * They have a line of their own, which the mark also takes without an error. A
 * short text about an option is as high as that.
 */
const HIGHER_IN_QA = 'min-h-[102px] @min-[305px]:min-h-[86px]'

type Props = {
  ref?: Ref<HTMLButtonElement>
  /** How many bundles have an order, or that nobody can tell. */
  count: number | 'unknown'
  isQa: boolean
  /** What only an option or the saved data can correct, so nothing can be pressed. */
  problem?: string
  /** What may work later. The field then tries again. */
  proxyProblem?: string
  isTrying: boolean
  onRetry: () => void
  onOpen: () => void
}

const titleOf = (count: Props['count'], hasError: boolean) => {
  if (count === 'unknown') return 'Bundle orders'
  // With an error, pressing the field doesn't open the modal.
  if (count === 0)
    return hasError ? 'No custom orders' : 'Order the first bundle'
  return `${count} custom order${count === 1 ? '' : 's'}`
}

/**
 * The whole field is one button. The line of its focus is inside, because the
 * frame that Storyblok gives the plugin would cut it.
 */
export function Field({
  ref,
  count,
  isQa,
  problem,
  proxyProblem,
  isTrying,
  onRetry,
  onOpen,
}: Props) {
  const error = problem ?? proxyProblem
  const content = (
    <>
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
      {/* The spaces separate the texts in the name that a screen reader reads. */}
      <span
        className={cn(
          'grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] gap-x-1 @min-[290px]:gap-x-2',
          // From the top, so that the count stays where it is when an error
          // arrives with more lines.
          problem && 'py-2',
          !problem &&
            (isQa
              ? 'self-start py-3 @min-[305px]:pt-5 @min-[305px]:pb-2'
              : 'self-start pt-4 pb-2 @min-[290px]:pt-5'),
        )}
      >
        <span
          className={cn(
            'whitespace-nowrap font-medium tabular-nums',
            isQa ? 'col-span-3 @min-[305px]:col-span-1' : 'col-span-2',
          )}
        >
          {titleOf(count, error !== undefined)}
        </span>{' '}
        {isQa && (
          <span className="col-start-1 row-start-3 mt-1 flex @min-[305px]:col-start-2 @min-[305px]:row-start-1 @min-[305px]:mt-0">
            <QaMark />
          </span>
        )}{' '}
        <span
          className={cn(
            'col-span-3 row-start-2 text-pretty text-xs/4',
            // Two lines, so that the mark under it doesn't move either.
            isQa && 'min-h-8 @min-[305px]:min-h-0',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {error ??
            (count === 0
              ? 'Choose which products shoppers see first'
              : 'Open to change them or add more')}
        </span>
        {proxyProblem && (
          // Read after the error, and shown before it.
          <TryAgain
            isTrying={isTrying}
            className={cn(
              'col-start-3 pr-1',
              isQa
                ? 'row-start-3 mt-1 @min-[305px]:row-start-1 @min-[305px]:mt-0'
                : 'row-start-1',
            )}
          />
        )}
      </span>
    </>
  )

  if (problem) {
    return (
      <Column>
        <div className={cn(BOX, isQa && HIGHER_IN_QA)}>{content}</div>
      </Column>
    )
  }
  return (
    <Column>
      <button
        ref={ref}
        type="button"
        onClick={error ? onRetry : onOpen}
        className={cn(
          BOX,
          'transition-[border-color] duration-150 ease-out hover:border-ring focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring',
        )}
      >
        {content}
        {!error && (
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0 text-faint"
          />
        )}
      </button>
    </Column>
  )
}

/** What the box measures itself with, because a plugin can be in any column. */
function Column({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="field"
      className="@container"
    >
      {children}
    </div>
  )
}

/** Both texts take the same room, so the error next to it doesn't move. */
function TryAgain({
  isTrying,
  className,
}: {
  isTrying: boolean
  className: string
}) {
  const text = (words: string, isShown: boolean): ReactNode => (
    <span
      aria-hidden={!isShown}
      className={cn('col-start-1 row-start-1', !isShown && 'invisible')}
    >
      {words}
    </span>
  )
  return (
    <span
      className={cn(
        'grid items-center font-medium text-primary-ink text-xs/5',
        className,
      )}
    >
      {text('Try again', !isTrying)}
      {text('Trying…', isTrying)}
    </span>
  )
}

/**
 * The field before Storyblok says what is saved, in the place it will have. When
 * the modal closes, that is the place it had.
 */
export function FieldFrame({ height }: { height?: number }) {
  return (
    <Column>
      <div
        aria-hidden
        className={BOX}
        style={{ height }}
      />
    </Column>
  )
}
