import { cn } from 'cn'
import { ArrowLeftIcon, Trash2Icon } from 'lucide-react'
import { type Ref, useId } from 'react'
import { Button } from '#components/button'
import type { PickedItem, PickerKind } from '#components/picker'
import { LoadingProduct, ProductRow } from '#components/product-row'
import {
  SortableHandle,
  SortableList,
  SortablePosition,
} from '#components/sortable-list'
import { EmptyState } from '#components/states'

type Props = {
  /** Its title, which has the focus when it takes the place of the results. */
  titleRef?: Ref<HTMLHeadingElement>
  listRef?: Ref<HTMLDivElement>
  kind: PickerKind
  items: PickedItem[]
  max?: number
  problem?: string
  onReorder: (ids: number[]) => void
  onRemove: (item: PickedItem) => void
  /** Where only one pane fits. */
  onBack: () => void
  className?: string
}

/** What is picked, in its order. */
export function PickerSelection({
  titleRef,
  listRef,
  kind: { one, many, hasPicture, hasPrice },
  items,
  max,
  problem,
  onReorder,
  onRemove,
  onBack,
  className,
}: Props) {
  const titleId = useId()
  const missing = items.filter(({ mark }) => mark === 'missing').length
  const count = max ? `${items.length} of ${max}` : `${items.length}`
  const summary = [
    `${count} ${(max ?? items.length) === 1 ? one : many}`,
    missing > 0 && `${missing} missing`,
  ]
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col short:overflow-y-auto', className)}
    >
      <div className="flex min-h-14 shrink-0 items-center gap-x-3 border-b px-4 py-2 @3xl:px-6">
        <Button
          size="icon"
          variant="ghost"
          aria-label={`All ${many}`}
          className="-ml-1.5 pointer-coarse:-ml-3 @3xl:hidden"
          onClick={onBack}
        >
          <ArrowLeftIcon />
        </Button>
        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            ref={titleRef}
            tabIndex={-1}
            className="w-fit rounded-sm font-medium text-base focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            Selection
          </h2>
          <p className="text-muted-foreground text-xs tabular-nums">
            {summary.filter(Boolean).join(', ')}
            {problem && <span className="text-destructive">. {problem}</span>}
          </p>
        </div>
      </div>
      <div
        ref={listRef}
        className="min-h-0 flex-1 overflow-y-auto short:flex-none short:overflow-visible"
      >
        {items.length > 0 ? (
          <SortableList
            aria-label="Selection"
            aria-busy={items.some(({ isLoading }) => isLoading)}
            items={items}
            labelOf={({ label }) => label}
            onReorder={onReorder}
          >
            {(item) => {
              const { label } = item
              return (
                <>
                  <SortableHandle
                    disabled={items.length === 1}
                    className={cn(
                      // Its dots start where the title of the modal does.
                      'pointer-coarse:pr-3.5',
                      items.length === 1 &&
                        'cursor-default! hover:bg-transparent hover:text-faint',
                    )}
                  />
                  <SortablePosition className="@max-xs:hidden" />
                  {item.isLoading ? (
                    <LoadingProduct
                      name={item.name}
                      hasPicture={hasPicture}
                      hasPrice={hasPrice}
                    />
                  ) : (
                    <ProductRow
                      name={item.name}
                      detail={item.detail}
                      picture={item.picture}
                      price={item.price}
                      mark={item.mark}
                      notSoldIn={item.notSoldIn}
                      hasPicture={hasPicture}
                    />
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${label}`}
                    // Its icon ends where the row does.
                    className="-mr-2.5 text-muted-foreground pointer-coarse:-mr-3.5"
                    onClick={() => onRemove(item)}
                  >
                    <Trash2Icon />
                  </Button>
                </>
              )
            }}
          </SortableList>
        ) : (
          <EmptyState
            title="Nothing is picked yet"
            action={
              <Button
                variant="outline"
                className="@3xl:hidden"
                onClick={onBack}
              >
                Pick {many}
              </Button>
            }
          >
            {`The ${many} that you pick appear here, in the order that shoppers see.`}
          </EmptyState>
        )}
      </div>
    </section>
  )
}
