import { cn } from 'cn'
import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import { type ReactNode, type Ref, useLayoutEffect, useRef } from 'react'
import { QaMark } from '#components/marks'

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
  icon: ReactNode
  /** What the field has: "5 custom orders". It stays with an error. */
  title: string
  /** What opening it is for. An error takes its place. */
  description: string
  isQa: boolean
  /** What only an option or the saved data can correct, so nothing can be pressed. */
  problem?: string
  /** What may work later. The button then tries again. */
  proxyProblem?: string
  /** What the editor can correct by opening it. */
  contentProblem?: string
  isTrying: boolean
  onRetry: () => void
  onOpen: () => void
  /** Adds "Update" next to the count, unless there is an error. */
  onUpdate?: () => void
  isUpdating?: boolean
  /** Of the button, or of the box in its place. */
  className?: string
}

/**
 * What opens the modal of a plugin, with what its field has. The line of its
 * focus is inside, because the frame that Storyblok gives the plugin would cut it.
 */
function FieldButton({
  ref,
  icon,
  title,
  description,
  isQa,
  problem,
  proxyProblem,
  contentProblem,
  isTrying,
  onRetry,
  onOpen,
  onUpdate,
  isUpdating = false,
  className,
}: Props) {
  const error = problem ?? proxyProblem ?? contentProblem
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
        {error ? <TriangleAlertIcon /> : icon}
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
          {title}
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
          {error ?? description}
        </span>
        {proxyProblem && (
          // Read after the error, and shown before it.
          <TwoTexts
            usual="Try again"
            busy="Trying…"
            isBusy={isTrying}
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
        <div className={cn(BOX, isQa && HIGHER_IN_QA, className)}>
          {content}
        </div>
      </Column>
    )
  }
  return (
    <Column>
      <button
        ref={ref}
        type="button"
        onClick={proxyProblem ? onRetry : onOpen}
        className={cn(
          BOX,
          'transition-[border-color] duration-150 ease-out hover:border-ring focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring',
          className,
        )}
      >
        {content}
        {!proxyProblem && (
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0 text-faint"
          />
        )}
      </button>
      {onUpdate && !error && (
        <Update
          isQa={isQa}
          isUpdating={isUpdating}
          onUpdate={onUpdate}
        />
      )}
    </Column>
  )
}

/** What the box measures itself with, because a plugin can be in any column. */
function Column({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="field"
      className="@container relative"
    >
      {children}
    </div>
  )
}

/** Both texts take the same room, so nothing next to them moves. */
function TwoTexts({
  usual,
  busy,
  isBusy,
  className,
}: {
  usual: string
  busy: string
  isBusy: boolean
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
      {text(usual, !isBusy)}
      {text(busy, isBusy)}
    </span>
  )
}

/**
 * Over the button that opens the modal, because one can't be inside the other. It
 * ends where the text of that one does, in the line where "Try again" would be.
 */
function Update({
  isQa,
  isUpdating,
  onUpdate,
}: {
  isQa: boolean
  isUpdating: boolean
  onUpdate: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  // When it goes away with the focus, what opens the modal gets it.
  useLayoutEffect(() => {
    const button = ref.current
    const opener = button?.previousElementSibling
    return () => {
      if (!document.hasFocus() || document.activeElement !== button) return
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])
  return (
    <button
      ref={ref}
      type="button"
      // It keeps the focus while it works.
      aria-disabled={isUpdating}
      onClick={isUpdating ? undefined : onUpdate}
      className={cn(
        'group absolute right-5.25 flex pl-1 outline-none pointer-coarse:min-h-11 @min-[290px]:right-6.25',
        isQa
          ? 'bottom-0 items-end pb-3.25 @min-[305px]:top-0 @min-[305px]:bottom-auto @min-[305px]:items-start @min-[305px]:pt-5.25 @min-[305px]:pb-0'
          : 'top-0 items-start pt-4.25 @min-[290px]:pt-5.25',
        isUpdating && 'cursor-default',
      )}
    >
      <TwoTexts
        usual="Update"
        busy="Updating…"
        isBusy={isUpdating}
        className={cn(
          'justify-items-end rounded-sm px-1 underline-offset-4 group-focus-visible:outline-2 group-focus-visible:outline-ring',
          !isUpdating && 'group-hover:underline',
        )}
      />
    </button>
  )
}

/**
 * The field before Storyblok says what is saved, in the place it will have. When
 * the modal closes, that is the place it had.
 */
function FieldFrame({ height }: { height?: number }) {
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

export { FieldButton, FieldFrame }
