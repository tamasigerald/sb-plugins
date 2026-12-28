import { type ReactNode, type Ref, useId, useRef } from 'react'
import { Button } from 'ui/components/button'
import { FieldButton } from 'ui/components/field-button'
import { QaMark } from 'ui/components/marks'
import { useGoneFocus } from 'ui/hooks/use-gone-focus'
import { useArrivingText, type useSavedCopies } from 'ui/hooks/use-saved-copies'
import { ImageIcon, TriangleAlertIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import { nameOf } from './image-file'
import type { LookImage as Image, Look } from './look'
import { LookImage } from './look-image'
import { BROKEN_IMAGE, NOT_AN_IMAGE, summaryOf } from './summary'
import { useImageFile } from './use-image-file'

type Status = {
  isQa: boolean
  /** What only an option or the saved data can correct. */
  problem?: string
  /** What may work later. */
  proxyProblem?: string
  isTrying: boolean
  onRetry: () => void
  /** What was chosen last isn't an image. */
  isRefused: boolean
  onChoose: () => void
}

type EmptyProps = Status & {
  ref?: Ref<HTMLButtonElement>
  /** Whether what the story has can't be read. */
  isUnreadable: boolean
}

/** Before the first image. All of it is the button that chooses one. */
export function EmptyField({
  isUnreadable,
  isRefused,
  onChoose,
  ...status
}: EmptyProps) {
  const hasError = (status.problem ?? status.proxyProblem) !== undefined
  const title = hasError ? 'No image' : 'Choose an image'
  return (
    <FieldButton
      icon={<ImageIcon />}
      title={isUnreadable ? 'Look' : title}
      description="Then link it to the products that appear in it"
      contentProblem={isRefused ? NOT_AN_IMAGE : undefined}
      onOpen={onChoose}
      {...status}
    />
  )
}

type Props = Status & {
  look: Look
  /** The new image, while the editor is asked about the points. */
  asked?: Image
  /** How many products Centra no longer returns. */
  missing: number
  /** The ones of the option `save`, compared with Centra. */
  copies: Pick<
    ReturnType<typeof useSavedCopies>,
    'hasCopies' | 'isUpdated' | 'isUpdating' | 'old' | 'update'
  >
  /** "Update" went away with the focus. */
  onUpdateGone: () => void
  max?: number
  labelOf: (id: number) => string
  /** What opens the modal, or tries again. */
  editRef?: Ref<HTMLButtonElement>
  changeRef?: Ref<HTMLButtonElement>
  questionRef?: Ref<HTMLFieldSetElement>
  onEdit: () => void
  onAnswer: (points: 'keep' | 'remove' | 'cancel') => void
  onBrokenImage: () => void
  /** From `useOpenedAt`. */
  openedAt: number
}

/** The image with its points, over how complete the look is. */
export function LookField({
  look,
  asked,
  labelOf,
  questionRef,
  onAnswer,
  onBrokenImage,
  openedAt,
  missing,
  max,
  copies,
  ...status
}: Props) {
  const { filename } = asked ?? look.image
  const file = useImageFile(filename, onBrokenImage, openedAt)
  const { problem, proxyProblem, isRefused } = status
  const error =
    (isRefused ? NOT_AN_IMAGE : undefined) ??
    problem ??
    proxyProblem ??
    (file.isBroken ? BROKEN_IMAGE : undefined)
  const summary = summaryOf(look, {
    missing,
    max,
    old: copies.old,
    isUpdated: copies.isUpdated,
    hasError: (problem ?? proxyProblem) !== undefined,
    isCovered: error !== undefined,
  })
  useArrivingText(summary.notice, asked !== undefined)
  const label = asked ? 'New image' : 'Image of the look'
  return (
    <div
      data-slot="field"
      className="@container"
    >
      <div className="overflow-clip rounded-lg border border-input bg-background">
        <LookImage
          file={file}
          label={[label, nameOf(filename)].filter(Boolean).join(', ')}
          points={look.points}
          labelOf={labelOf}
        />
        {asked ? (
          <Question
            ref={questionRef}
            count={look.points.length}
            isBroken={file.isBroken}
            onAnswer={onAnswer}
          />
        ) : (
          <Summary
            summary={summary}
            error={error}
            copies={copies}
            {...status}
          />
        )}
      </div>
    </div>
  )
}

const BUTTONS = 'mt-2 grid grid-cols-2 gap-2 *:px-2'

/** Two lines, so that a longer text that arrives later moves nothing. */
function Description({
  id,
  isError = false,
  children,
}: {
  id: string
  isError?: boolean
  children: ReactNode
}) {
  return (
    <p
      id={id}
      className={cn(
        'flex min-h-8 gap-1 text-xs/4',
        isError ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {isError && (
        <TriangleAlertIcon
          aria-hidden
          className="mt-0.5 size-3 shrink-0"
        />
      )}
      <span className="text-pretty">{children}</span>
    </p>
  )
}

function Update({
  about,
  isUpdating,
  onUpdate,
  onGone,
}: {
  /** The ID of the text that says why. */
  about: string
  isUpdating: boolean
  onUpdate: () => void
  onGone: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useGoneFocus(ref, onGone)
  return (
    <Button
      ref={ref}
      variant="link"
      size="sm"
      aria-describedby={about}
      // It keeps the focus while it works, and a press then does nothing.
      aria-disabled={isUpdating}
      onClick={onUpdate}
      className={cn(
        // Both texts fit, so what is next to it never moves. For a finger it is
        // also over the text under it.
        '-my-1 relative pointer-coarse:-my-3 ml-auto min-w-14.75 justify-end px-0',
        isUpdating &&
          'cursor-default text-muted-foreground not-disabled:hover:no-underline active:scale-100',
      )}
    >
      {isUpdating ? 'Updating…' : 'Update'}
    </Button>
  )
}

type SummaryProps = Status &
  Pick<
    Props,
    'copies' | 'editRef' | 'changeRef' | 'onEdit' | 'onUpdateGone'
  > & {
    summary: ReturnType<typeof summaryOf>
    /** What is wrong, unless it is the look itself. */
    error?: string
  }

function Summary({
  summary,
  error: otherError,
  copies: { hasCopies, isUpdating, update },
  isQa,
  problem,
  proxyProblem,
  isTrying,
  editRef,
  changeRef,
  onRetry,
  onChoose,
  onEdit,
  onUpdateGone,
}: SummaryProps) {
  const id = useId()
  const error = otherError ?? summary.problem
  const canRetry = !problem && proxyProblem !== undefined
  // It stays while it works, also when a change has just written the copies.
  const hasUpdate =
    summary.notice !== undefined || (isUpdating && hasCopies && !error)
  // Three counts, or two next to "Update", have to fit in one line of a narrow
  // column, so that nothing moves.
  const isTight = summary.hasMissing || (hasUpdate && summary.isLong)
  const shortTitle = isQa && isTight ? summary.shortTitle : undefined
  const retry = isTrying ? 'Trying…' : 'Try again'
  return (
    <div className="p-3">
      <div className="flex items-center gap-2">
        <p
          id={`${id}-title`}
          className={cn(
            'font-medium tabular-nums',
            isTight &&
              'text-xs/5 tracking-tight @min-[305px]:text-sm/5 @min-[305px]:tracking-normal',
          )}
        >
          {shortTitle ? (
            <>
              <span className="@min-[350px]:hidden">{shortTitle}</span>
              <span className="@max-[350px]:hidden">{summary.title}</span>
            </>
          ) : (
            summary.title
          )}
        </p>
        {isQa && <QaMark />}
        {hasUpdate && (
          <Update
            about={`${id}-text`}
            isUpdating={isUpdating}
            onUpdate={update}
            onGone={onUpdateGone}
          />
        )}
      </div>
      <Description
        id={`${id}-text`}
        isError={error !== undefined}
      >
        {error ?? summary.description}
      </Description>
      <div className={BUTTONS}>
        <Button
          ref={changeRef}
          variant="outline"
          onClick={onChoose}
        >
          Change image
        </Button>
        <Button
          ref={editRef}
          disabled={problem !== undefined}
          aria-describedby={`${id}-title ${id}-text`}
          onClick={canRetry ? onRetry : onEdit}
        >
          {canRetry ? retry : summary.action}
        </Button>
      </div>
    </div>
  )
}

function Question({
  ref,
  count,
  isBroken,
  onAnswer,
}: {
  ref?: Ref<HTMLFieldSetElement>
  count: number
  isBroken: boolean
  onAnswer: Props['onAnswer']
}) {
  const id = useId()
  const places = count === 1 ? 'It keeps its place' : 'They keep their places'
  return (
    <fieldset
      ref={ref}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      // Inside, because the box cuts it, and with its corners.
      className="min-w-0 rounded-b-[7px] p-3 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="flex items-center justify-between gap-2">
        <p
          id={`${id}-title`}
          className="font-medium"
        >
          {count === 1 ? 'Keep the point?' : `Keep the ${count} points?`}
        </p>
        <Button
          variant="link"
          size="sm"
          className="-my-1 pointer-coarse:-my-3 pointer-coarse:min-w-11 justify-end px-0"
          onClick={() => onAnswer('cancel')}
        >
          Cancel
        </Button>
      </div>
      <Description
        id={`${id}-text`}
        isError={isBroken}
      >
        {isBroken
          ? BROKEN_IMAGE
          : `${places} on the new image. The products stay either way.`}
      </Description>
      <div className={BUTTONS}>
        <Button
          variant="outline"
          onClick={() => onAnswer('remove')}
        >
          Remove points
        </Button>
        <Button onClick={() => onAnswer('keep')}>Keep points</Button>
      </div>
    </fieldset>
  )
}
