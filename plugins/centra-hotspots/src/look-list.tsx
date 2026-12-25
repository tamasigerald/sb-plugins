import { type Ref, useId } from 'react'
import { Badge } from 'ui/components/badge'
import { Button } from 'ui/components/button'
import { ListStatus } from 'ui/components/list-pane'
import {
  type Outside,
  SortableHandle,
  SortableList,
  SortablePosition,
} from 'ui/components/sortable-list'
import { EmptyState } from 'ui/components/states'
import { PlusIcon, Trash2Icon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import type { View } from './look'
import { nameOfRow, type ProductRow } from './look-rows'
import { ProductLine } from './product-line'
import type { CountText } from './summary'

type Props = {
  titleRef?: Ref<HTMLHeadingElement>
  view: View
  rows: ProductRow[]
  count: CountText
  /** What failed, while the rows stay. */
  problem?: string
  onRetry?: () => void
  isLoading: boolean
  hasPrice: boolean
  isFull: boolean
  /** The index of the point whose card is open. */
  open?: number
  /** Where a product can also be dropped: the image, when it is next to the list. */
  outside?: Outside
  onAdd: () => void
  onRemove: (id: number, name: string) => void
  onReorder: (ids: number[]) => void
  onOpen: (index: number) => void
  /** The product that the pointer is over, or none. */
  onPointAt: (id?: number) => void
}

/** The products of the look, in the order of the list view. */
export function LookList({
  titleRef,
  view,
  rows,
  count,
  problem,
  onRetry,
  isLoading,
  hasPrice,
  isFull,
  open,
  outside,
  onAdd,
  onRemove,
  onReorder,
  onOpen,
  onPointAt,
}: Props) {
  const countId = useId()
  const fullId = useId()
  /** The error takes the place of the count, which says why nothing is added. */
  const whyId = problem ? fullId : countId
  const isEmpty = rows.length === 0
  const canDrag = rows.length > 1 || outside !== undefined
  return (
    <>
      <div className="min-h-19 shrink-0 border-b px-4 pt-2.5 pb-3 pointer-coarse:min-h-22">
        <div className="flex min-h-8 items-center gap-2 pointer-coarse:min-h-11">
          <h2
            ref={titleRef}
            tabIndex={-1}
            className="rounded-sm font-medium text-base focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            Products
          </h2>
          {!isEmpty && (
            <Button
              variant="outline"
              // Over the part of "Try again" that a finger can also press.
              className="relative z-1 ml-auto"
              disabled={isFull}
              aria-describedby={isFull ? whyId : undefined}
              onClick={onAdd}
            >
              <PlusIcon aria-hidden />
              Add products
            </Button>
          )}
        </div>
        <ListStatus
          id={countId}
          problem={problem}
          onRetry={onRetry}
          className="mt-0 h-5 px-0"
        >
          <span className={cn('truncate', count.isWrong && 'text-destructive')}>
            {count.text}
          </span>
        </ListStatus>
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto short:flex-none short:overflow-visible"
        onPointerOver={({ target, pointerType }) => {
          if (pointerType !== 'mouse' || !(target instanceof Element)) return
          const item = target.closest('[data-slot=sortable-item]')
          const index = item
            ? [...(item.parentElement?.children ?? [])].indexOf(item)
            : -1
          onPointAt(rows[index]?.id)
        }}
        onPointerLeave={() => onPointAt()}
      >
        {isEmpty ? (
          <EmptyState
            title="No products yet"
            action={
              <Button
                variant="outline"
                onClick={onAdd}
              >
                Pick products
              </Button>
            }
          >
            Pick the ones that appear in the image.
            {view === 'points' && ' Then press the image where each one is.'}
          </EmptyState>
        ) : (
          <SortableList
            aria-label="Products"
            aria-busy={isLoading && rows.some(({ item }) => item === undefined)}
            items={rows}
            labelOf={nameOfRow}
            onReorder={onReorder}
            outside={outside}
          >
            {(row) => {
              const name = nameOfRow(row)
              return (
                <>
                  <SortableHandle
                    disabled={!canDrag}
                    className={cn(
                      // Its dots are on the margin of the texts above.
                      'pointer-coarse:[&>svg]:-translate-x-1.5',
                      !canDrag &&
                        'cursor-default! hover:bg-transparent hover:text-faint',
                    )}
                  />
                  <SortablePosition className="@max-sm:hidden" />
                  <ProductLine
                    row={row}
                    isLoading={isLoading}
                    hasPrice={hasPrice}
                    under={
                      view === 'points' && (
                        <Places
                          numbers={row.in}
                          open={open}
                          onOpen={onOpen}
                        />
                      )
                    }
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${name}`}
                    className="-mr-1.5 text-muted-foreground pointer-coarse:-mr-2.5"
                    onClick={() => onRemove(row.id, name)}
                  >
                    <Trash2Icon />
                  </Button>
                </>
              )
            }}
          </SortableList>
        )}
      </div>
      {isFull && problem && (
        // Under the list it moves nothing.
        <p
          id={fullId}
          className={cn(
            'shrink-0 border-t bg-background px-4 py-2 text-muted-foreground text-xs tabular-nums short:sticky short:bottom-0',
            count.isWrong && 'text-destructive',
          )}
        >
          {count.text}
        </p>
      )}
    </>
  )
}

type PlacesProps = {
  /** From 1. */
  numbers: number[]
  open?: number
  onOpen: (index: number) => void
}

/** The points of a product, each one a button that opens it. */
function Places({ numbers, open, onOpen }: PlacesProps) {
  if (numbers.length === 0)
    return <Badge className="mt-2 pointer-coarse:mb-1">Unplaced</Badge>
  return (
    <span className="mt-2 flex flex-wrap gap-2 pointer-coarse:mt-3 pointer-coarse:mb-2.5 pointer-coarse:gap-5">
      {numbers.map((number) => {
        const isOpen = open === number - 1
        return (
          <button
            key={number}
            type="button"
            aria-label={`Point ${number}`}
            aria-expanded={isOpen}
            onClick={() => onOpen(number - 1)}
            className={cn(
              'relative grid size-6 place-items-center rounded-full font-medium text-xs tabular-nums transition-[background-color] duration-150 ease-out before:absolute before:-inset-1 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 pointer-coarse:before:-inset-2.5',
              isOpen
                ? 'border-2 border-primary bg-background text-primary-ink'
                : 'bg-primary text-primary-foreground hover:bg-primary-dark',
            )}
          >
            {number}
          </button>
        )
      })}
    </span>
  )
}
