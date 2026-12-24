import type { ComponentProps } from 'react'
import { FieldButton } from 'ui/components/field-button'
import { SortableList } from 'ui/components/sortable-list'
import { PackageIcon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import { ItemRow } from './item-row'
import type { Limit } from './limits'
import { labelOf, type Row } from './rows'
import { countText, FACTS, type ItemType, manyOf } from './types'

/**
 * What the mark of the missing ones means, once for all of them. With a limit
 * it is shorter, because both have to fit in two lines.
 */
const missingText = (count: number, limit?: Limit) =>
  limit
    ? `${limit.short} ${count} missing, maybe inactive or not sold here.`
    : `${count} missing, maybe inactive or outside the proxy’s markets.`

type Props = Pick<
  ComponentProps<typeof FieldButton>,
  | 'ref'
  | 'isQa'
  | 'problem'
  | 'proxyProblem'
  | 'isTrying'
  | 'onRetry'
  | 'onOpen'
> & {
  /** Nothing, when what the story has can't be read. */
  rows?: Row[]
  /** Of the rows. Nothing, before one was ever picked. */
  type?: ItemType
  /** What can be picked. */
  offered: ItemType[]
  /** What is picked is of a type that can't be read, and others are offered. */
  typeProblem?: string
  limit?: Limit
  /** Whether the products have a price, which can have its own line. */
  hasPrice: boolean
  isLoading: boolean
  /** Whether a notice needs a place under the list. */
  hasNotices: boolean
  onReorder: (ids: number[]) => void
  onRemove: (id: number, name: string) => void
}

/** What the button says of the selection, and what is wrong with it. */
const summaryOf = ({
  rows,
  type,
  offered,
  typeProblem,
  limit,
  hasError,
}: Pick<Props, 'rows' | 'type' | 'offered' | 'typeProblem' | 'limit'> & {
  hasError: boolean
}) => {
  if (!rows) return { title: 'Selection', description: '' }
  // Before one is picked, it can be of any type that is offered.
  const [only, ...others] = offered
  const wanted = others.length > 0 ? undefined : only
  if (rows.length === 0) {
    const { one, many } = wanted
      ? FACTS[wanted]
      : { one: 'item', many: 'items' }
    const first = `Pick the first ${one}`
    const summary = wanted
      ? {
          title: first,
          description:
            limit?.text ?? 'Choose what shoppers see, and in which order',
        }
      : {
          // The types take the two lines under it. A title has no full stop.
          title: limit?.text.slice(0, -1) ?? first,
          description: `Choose ${manyOf(offered)}`,
        }
    // With an error, pressing the button doesn't open the picker.
    return hasError ? { ...summary, title: `No ${many}` } : summary
  }
  const missing = rows.filter(({ item }) => item === null).length
  return {
    title: countText(rows.length, type),
    description:
      missing > 0 ? missingText(missing) : 'Open to change them or add more',
    contentProblem:
      typeProblem ??
      (limit && missing > 0 ? missingText(missing, limit) : limit?.text),
  }
}

/** The selection in its order, under the button that opens the picker. */
export function Field({
  ref,
  rows,
  type,
  offered,
  typeProblem,
  limit,
  hasPrice,
  isLoading,
  hasNotices,
  onReorder,
  onRemove,
  ...button
}: Props) {
  const hasError = (button.problem ?? button.proxyProblem) !== undefined
  const summary = summaryOf({
    rows,
    type,
    offered,
    typeProblem,
    limit,
    hasError,
  })
  const hasRows = rows !== undefined && rows.length > 0
  return (
    <div className="@container">
      <FieldButton
        ref={ref}
        icon={<PackageIcon />}
        className={cn(hasRows && 'rounded-b-none')}
        {...summary}
        {...button}
      />
      {hasRows && type && (
        <SortableList
          aria-label={`Picked ${FACTS[type].many}`}
          aria-busy={isLoading && rows.some(({ item }) => item === undefined)}
          items={rows}
          labelOf={(row) => labelOf(type, row)}
          onReorder={onReorder}
          className={cn(
            'rounded-b-lg border border-input border-t-0 bg-background *:px-1 *:last:rounded-b-[7px] *:last:border-b-0',
            // A name of two lines fits, and the mark of a missing one, so a row is
            // as high before its data.
            type === 'product' ? '*:min-h-17.25' : '*:min-h-15.25',
            type === 'product' && hasPrice && '@max-sm:*:min-h-23.25',
          )}
        >
          {(row) => (
            <ItemRow
              type={type}
              row={row}
              isAlone={rows.length === 1}
              isLoading={isLoading}
              onRemove={() => onRemove(row.id, labelOf(type, row))}
            />
          )}
        </SortableList>
      )}
      {hasNotices && <div className="h-14 pointer-coarse:h-18" />}
    </div>
  )
}
