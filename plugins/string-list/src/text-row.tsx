import { Button } from 'ui/components/button'
import { SortableHandle } from 'ui/components/sortable-list'
import { Trash2Icon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import type { Problem } from './problems'
import { elementIdOf, pasteLine } from './text-element'
import type { Row } from './use-rows'

/** The same for the text and for its copy, so that both wrap in the same place. */
const TEXT =
  'col-start-1 row-start-1 whitespace-pre-wrap px-2 py-5 text-sm/5 [overflow-wrap:anywhere] pointer-coarse:text-base/6'

type Props = {
  row: Row
  label: string
  position: number
  total: number
  problem?: Problem
  onWrite: (value: string, after: number, inputType?: string) => void
  onEnter: () => void
  onRemoveEmpty: () => void
  onRemove: (isKeyboard: boolean) => void
  onLeave: () => void
}

export function TextRow({
  row,
  label,
  position,
  total,
  problem,
  onWrite,
  onEnter,
  onRemoveEmpty,
  onRemove,
  onLeave,
}: Props) {
  const isAlone = total === 1
  const problemId = `${elementIdOf(row.id)}-problem`
  return (
    <>
      <SortableHandle
        disabled={isAlone}
        className={cn(
          'mt-2.5',
          isAlone && 'cursor-default! hover:bg-transparent hover:text-faint',
        )}
      />
      <div className="grid min-w-0 flex-1">
        {/* A copy of the text, which makes the row as high as its lines. */}
        <span
          aria-hidden
          className={cn(TEXT, 'invisible')}
        >
          {`${row.text}\u200b`}
        </span>
        <textarea
          id={elementIdOf(row.id)}
          rows={1}
          autoComplete="off"
          placeholder="Write a text"
          aria-label={`Text ${position} of ${total}`}
          aria-invalid={problem && problem.kind !== 'full'}
          aria-describedby={problem && problemId}
          value={row.text}
          onChange={({ target, nativeEvent }) => {
            const { value, selectionEnd } = target
            // The keyboard of some phones sends this and no Enter key.
            const { inputType } = nativeEvent as InputEvent
            if (inputType === 'insertLineBreak') onEnter()
            else onWrite(value, value.length - selectionEnd, inputType)
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData('text/plain')
            if (pasteLine(event.currentTarget, pasted)) event.preventDefault()
          }}
          onKeyDown={(event) => {
            // A keyboard that is composing a letter uses these keys too.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Enter') {
              event.preventDefault()
              if (!event.repeat) onEnter()
            }
            if (event.key === 'Backspace' && row.text === '') {
              event.preventDefault()
              if (!event.repeat) onRemoveEmpty()
            }
          }}
          onBlur={onLeave}
          className={cn(
            TEXT,
            'size-full touch-manipulation resize-none overflow-hidden rounded-lg bg-transparent placeholder:text-muted-foreground focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring aria-invalid:focus-visible:outline-destructive',
          )}
        />
        {problem && (
          // In the room under the text, so that the row stays as high as it was.
          <p
            id={problemId}
            className="pointer-events-none -mt-5 mb-1 px-2 text-destructive text-xs/4"
          >
            {problem.text}
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${label}`}
        disabled={isAlone && row.text === ''}
        onClick={(event) => onRemove(event.detail === 0)}
        className="mt-3.5 text-muted-foreground pointer-coarse:mt-2.5"
      >
        <Trash2Icon />
      </Button>
    </>
  )
}
