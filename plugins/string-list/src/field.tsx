import { useEffect, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Button } from 'ui/components/button'
import { SortableList } from 'ui/components/sortable-list'
import { PlusIcon } from 'ui/lib/icons'
import { FIELD_NOTICE, toast } from 'ui/lib/toast'
import { cn } from 'ui/lib/utils'
import {
  charactersOf,
  countOf,
  countText,
  textsText,
  UNSAVED,
} from './problems'
import { focusText } from './text-element'
import { TextRow } from './text-row'
import { type Row, type RowsProps, useRows } from './use-rows'

const BOX = 'rounded-lg border border-input bg-background'

/** Short enough to be heard, or to fit in a notice of one line. */
const labelOf = ({ text }: Row, most = 40) => {
  const characters = charactersOf(text)
  if (characters.length === 0) return 'empty text'
  if (characters.length <= most) return characters.join('')
  return `${characters
    .slice(0, most - 1)
    .join('')
    .trimEnd()}…`
}

/** One row for each text, to write in, order and remove. */
export function Field(props: RowsProps) {
  const { rows, problems, unsaved, caret, ...list } = useRows(props)
  const { maxRows } = props.limits

  useLayoutEffect(() => {
    if (caret) focusText(caret)
  }, [caret])

  /** What has the focus, or had it before a notice, which says nothing here. */
  const focused = useRef<EventTarget>(undefined)
  useEffect(() => {
    const enter = ({ target }: FocusEvent) => {
      focused.current = target ?? undefined
    }
    const leave = ({ relatedTarget }: FocusEvent) => {
      if (!relatedTarget && document.hasFocus()) focused.current = undefined
    }
    document.addEventListener('focusin', enter)
    document.addEventListener('focusout', leave)
    return () => {
      document.removeEventListener('focusin', enter)
      document.removeEventListener('focusout', leave)
    }
  }, [])

  const notify = (text: string, undo: () => void) =>
    toast(text, {
      // Low enough to cover the version line and not "Add a text".
      classNames: FIELD_NOTICE,
      action: { label: 'Undo', onClick: undo },
    })

  const write = (...written: Parameters<typeof list.write>) => {
    const paste = list.write(...written)
    if (!paste) return
    const texts = textsText(paste.added)
    notify(`${texts} added`, () => {
      const before = focused.current
      const focusPasted = flushSync(() => paste.undo(`${texts} removed`))
      // The notice gives the focus back itself, but not to a row that is gone,
      // or to a button that is disabled now that its row is the only one.
      if (
        before instanceof Element &&
        (!before.isConnected || before.matches(':disabled'))
      ) {
        focusPasted?.()
      }
    })
  }

  const remove = (row: Row, isKeyboard: boolean) => {
    const undo = list.remove(row.id, isKeyboard)
    if (!undo) return
    const name = `“${labelOf(row, 20)}”`
    notify(`${name} removed`, () => undo(`${name} is back`))
  }

  const isTooMany = maxRows !== undefined && countOf(rows) > maxRows
  return (
    <div className="@container">
      <SortableList
        aria-label="Texts"
        items={rows}
        labelOf={(row) => labelOf(row)}
        onReorder={list.reorder}
        className={cn(
          BOX,
          '*:items-start *:py-0 *:pr-1.5 *:first:rounded-t-[7px] *:last:rounded-b-[7px] *:last:border-b-0',
        )}
      >
        {(row) => (
          <TextRow
            row={row}
            label={labelOf(row)}
            position={rows.indexOf(row) + 1}
            total={rows.length}
            problem={problems.get(row.id)}
            onWrite={(...written) => write(row.id, ...written)}
            onEnter={() => list.addBelow(row.id)}
            onRemoveEmpty={() => list.removeEmpty(row.id)}
            onRemove={(isKeyboard) => remove(row, isKeyboard)}
            onLeave={() => list.leave(row.id)}
          />
        )}
      </SortableList>
      <div className="mt-2 flex items-center justify-between gap-3">
        <Button
          variant="outline"
          disabled={maxRows !== undefined && countOf(rows) >= maxRows}
          onClick={list.addAtEnd}
          // At the edge of the plugin's page, which would cut it outside.
          className="pl-3 focus-visible:-outline-offset-2"
        >
          <PlusIcon aria-hidden />
          Add a text
        </Button>
        {/* In the place of the count, because nothing may move while writing. */}
        {unsaved === 'errors' && (
          <p className="text-balance text-right text-destructive text-xs/4">
            {UNSAVED}
          </p>
        )}
        {unsaved === 'allowed' && (
          <Button
            variant="outline"
            onClick={(event) => list.save(event.detail === 0)}
            className="px-3 focus-visible:-outline-offset-2"
          >
            Save the list
          </Button>
        )}
        {!unsaved && maxRows !== undefined && (
          <p
            className={cn(
              'text-right text-xs tabular-nums',
              isTooMany ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {countText(rows, maxRows)}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * The field before Storyblok says what is saved: the place of its first row, and
 * the room of the button under it.
 */
export function FieldFrame() {
  return (
    <div
      aria-hidden
      className="pb-10 pointer-coarse:pb-13"
    >
      <div className={cn(BOX, 'h-15.5 pointer-coarse:h-16.5')} />
    </div>
  )
}
