import { Button } from 'ui/components/button'
import { LoadingProduct, ProductRow } from 'ui/components/product-row'
import { SortableHandle } from 'ui/components/sortable-list'
import { Trash2Icon } from 'ui/lib/icons'
import { labelOf, productOf, type Row } from 'ui/lib/item-rows'
import type { ItemType } from 'ui/lib/item-types'
import { cn } from 'ui/lib/utils'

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
        <LoadingProduct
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
