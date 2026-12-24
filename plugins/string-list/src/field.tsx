import { useLayoutEffect } from 'react'
import { Button } from 'ui/components/button'
import { SortableList } from 'ui/components/sortable-list'
import { announce } from 'ui/lib/announce'
import { PlusIcon } from 'ui/lib/icons'
import { toast } from 'ui/lib/toast'
import { cn } from 'ui/lib/utils'
import { countOf, countText, type Limits } from './problems'
import { focusText } from './text-element'
import { TextRow } from './text-row'
import { type Row, useRows } from './use-rows'

const BOX = 'rounded-lg border border-input bg-background'

/** Short enough to be heard, or to fit in a notice of one line. */
const labelOf = ({ text }: Row, most = 40) => {
  const words = text.trim()
  if (words === '') return 'empty text'
  return words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words
}

/** Low enough to cover the version line and not "Add a text", with its shadow. */
const NOTICE = {
  toast: 'px-3! py-1.5! shadow-raised!',
  content: 'min-w-0',
  title: 'truncate',
}

type Props = {
  /** What the story has. */
  texts: string[]
  limits: Limits
  onSave: (texts: string[]) => void
}

/** One row for each text, to write in, order and remove. */
export function Field({ texts, limits, onSave }: Props) {
  const { rows, problems, caret, ...list } = useRows(texts, limits, onSave)
  const { maxRows } = limits

  useLayoutEffect(() => {
    if (caret) focusText(caret)
  }, [caret])

  const remove = (row: Row, isKeyboard: boolean) => {
    const undo = list.remove(row.id, isKeyboard)
    if (!undo) return
    const name = `“${labelOf(row, 20)}”`
    toast(`${name} removed`, {
      classNames: NOTICE,
      action: {
        label: 'Undo',
        onClick: () => {
          undo()
          announce(`${name} is back`)
        },
      },
    })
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
            onWrite={(value, after) => list.write(row.id, value, after)}
            onEnter={() => list.addBelow(row.id)}
            onRemoveEmpty={() => list.removeEmpty(row.id)}
            onRemove={(isKeyboard) => remove(row, isKeyboard)}
            onLeave={list.leave}
          />
        )}
      </SortableList>
      <div className="mt-2 flex items-center justify-between gap-3">
        <Button
          variant="outline"
          disabled={maxRows !== undefined && countOf(rows) >= maxRows}
          onClick={list.addAtEnd}
          className="pl-3"
        >
          <PlusIcon aria-hidden />
          Add a text
        </Button>
        {maxRows !== undefined && (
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

/** The field before Storyblok says what is saved: the place of its first row. */
export function FieldFrame() {
  return (
    <div
      aria-hidden
      className={cn(BOX, 'h-15.5 pointer-coarse:h-16.5')}
    />
  )
}
