import { Button } from 'ui/components/button'
import { ProductRow } from 'ui/components/product-row'
import { Skeleton } from 'ui/components/skeleton'
import { SortableHandle } from 'ui/components/sortable-list'
import { Trash2Icon } from 'ui/lib/icons'
import { cn } from 'ui/lib/utils'
import { labelOf, productOf, type Row } from './rows'
import type { ItemType } from './types'

type Props = {
  type: ItemType
  row: Row
  isAlone: boolean
  isLoading: boolean
  onRemove: () => void
}

export function ItemRow({ type, row, isAlone, isLoading, onRemove }: Props) {
  const hasPicture = type === 'product'
  return (
    <>
      <SortableHandle
        disabled={isAlone}
        className={cn(
          // Its dots start where the icon of the button above does.
          'w-6 pointer-coarse:-mr-1 pointer-coarse:justify-items-start pointer-coarse:pl-1',
          isAlone && 'cursor-default! hover:bg-transparent hover:text-faint',
        )}
      />
      {isLoading && row.item === undefined ? (
        <LoadingItem
          name={row.saved.name}
          hasPicture={hasPicture}
        />
      ) : (
        <ProductRow
          {...productOf(type, row)}
          hasPicture={hasPicture}
          hasReason={false}
        />
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${labelOf(type, row)}`}
        onClick={onRemove}
        // Its end is the one of the arrow above.
        className="text-muted-foreground pointer-coarse:justify-end pointer-coarse:pr-1.75"
      >
        <Trash2Icon />
      </Button>
    </>
  )
}

/** Where the picture and the lines of the item will be. */
function LoadingItem({
  name,
  hasPicture,
}: {
  /** The one that the story has, if any. */
  name?: string
  hasPicture: boolean
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-x-3 @max-xs:gap-x-1.5">
      {hasPicture && <Skeleton className="size-10 shrink-0" />}
      <div className="min-w-0 flex-1">
        {name ? (
          <p className="line-clamp-2 wrap-anywhere">{name}</p>
        ) : (
          <div className="flex h-5 items-center">
            <Skeleton className="h-3.5 w-4/5 max-w-40" />
          </div>
        )}
        {hasPicture && (
          <div className="flex h-4 items-center">
            <Skeleton className="h-3 w-1/2 max-w-24" />
          </div>
        )}
      </div>
    </div>
  )
}
