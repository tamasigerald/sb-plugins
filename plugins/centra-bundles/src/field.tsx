import type { ReactNode, Ref } from 'react'
import { QaMark } from 'ui/components/marks'
import { ChevronRightIcon, LayersIcon, TriangleAlertIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'

/**
 * As high with an error as without one, because one of the proxy arrives later.
 * In a narrow column that takes four lines.
 */
const BOX =
  'flex min-h-[102px] w-full items-center gap-3 rounded-lg border border-input bg-background py-2 pr-2 pl-3 text-left @min-[290px]:min-h-[86px]'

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

const titleOf = (count: Props['count']) => {
  if (count === 'unknown') return 'Bundle orders'
  if (count === 0) return 'Order the first bundle'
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
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-medium tabular-nums">
          {titleOf(count)} {isQa && <QaMark />}
        </span>{' '}
        <span
          className={cn(
            'block text-pretty text-xs/4',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {error ??
            (count === 0
              ? 'Choose which products shoppers see first'
              : 'Open to change them or add more')}
        </span>
      </span>{' '}
    </>
  )

  if (problem) {
    return (
      <Column>
        <div className={BOX}>{content}</div>
      </Column>
    )
  }
  return (
    <Column>
      <button
        ref={ref}
        type="button"
        aria-haspopup={error ? undefined : 'dialog'}
        onClick={error ? onRetry : onOpen}
        className={cn(
          BOX,
          'transition-[border-color] duration-150 ease-out hover:border-ring focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring',
        )}
      >
        {content}
        {error ? (
          <TryAgain isTrying={isTrying} />
        ) : (
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0 text-faint"
          />
        )}
      </button>
    </Column>
  )
}

/** What the box measures itself with, to know how many lines an error takes. */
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
function TryAgain({ isTrying }: { isTrying: boolean }) {
  const text = (words: string, isShown: boolean): ReactNode => (
    <span
      aria-hidden={!isShown}
      className={cn('col-start-1 row-start-1', !isShown && 'invisible')}
    >
      {words}
    </span>
  )
  return (
    <span className="grid shrink-0 pr-1 font-medium text-primary-ink text-xs">
      {text('Try again', !isTrying)}
      {text('Trying…', isTrying)}
    </span>
  )
}

/** The field before Storyblok says what is saved, in the place it will have. */
export function FieldFrame() {
  return (
    <Column>
      <div
        aria-hidden
        className={BOX}
      />
    </Column>
  )
}
