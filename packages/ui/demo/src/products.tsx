import { Button } from '#components/button'
import {
  MissingMark,
  MissingReason,
  NewMark,
  NotSoldIn,
} from '#components/marks'
import { Picture } from '#components/picture'
import { ProductRow } from '#components/product-row'
import { SortableHandle, SortablePosition } from '#components/sortable-list'
import { placeIn, useSortableItem } from '#lib/sortable'
import { cn } from '#lib/utils'
import { type Bundle, detailOf, type Item, labelOf, nameOf } from './data'
import { useDemo } from './demo-context'

type Props = { bundle: Bundle; section: number; item: Item }

function Remove({ bundle, section, item }: Props) {
  const { removeProduct } = useDemo()
  return (
    <Button
      size="sm"
      variant="outline"
      aria-label={`Remove ${labelOf(item)}`}
      onClick={() => removeProduct(bundle, section, item.id)}
    >
      Remove
    </Button>
  )
}

export function BundleRow(props: Props) {
  const { item } = props
  return (
    <>
      <SortableHandle />
      <SortablePosition />
      <ProductRow
        name={nameOf(item)}
        detail={detailOf(item)}
        picture={item.product?.picture}
        price={item.product?.price}
        mark={item.state === 'ok' ? undefined : item.state}
        notSoldIn={item.product?.notIn}
      >
        {item.state === 'missing' && <Remove {...props} />}
      </ProductRow>
    </>
  )
}

/** The whole card is the handle. */
export function BundleCard(props: Props) {
  const { item } = props
  const { product } = item
  const { handleRef, isDragging, position, total } = useSortableItem()
  return (
    <>
      <button
        ref={handleRef}
        type="button"
        className={cn(
          'flex flex-1 select-none flex-col rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2',
          isDragging ? 'cursor-grabbing!' : 'cursor-grab!',
        )}
      >
        {/* No label: the name has to have the text that is seen. */}
        <span className="sr-only">Move </span>
        <span className="relative block w-full">
          <Picture
            src={product?.picture}
            className="aspect-square h-auto w-full rounded-lg"
          />
          <span className="absolute top-2 right-2 flex">
            {item.state === 'new' && <NewMark />}
          </span>
          <span className="absolute inset-x-2 bottom-2 flex">
            {!product && <MissingMark />}
          </span>
        </span>
        <span className="grid gap-0.5 px-1.5 py-2">
          <span className="line-clamp-2">{nameOf(item)}</span>
          <span className="block text-pretty text-muted-foreground text-xs tabular-nums">
            {product ? detailOf(item) : <MissingReason />}
          </span>
          {product && (
            <span className="text-muted-foreground text-xs tabular-nums">
              {product.price}
            </span>
          )}
          <NotSoldIn markets={product?.notIn ?? []} />
        </span>
        <span className="sr-only">, {placeIn(position, total)}</span>
      </button>
      <SortablePosition className="absolute top-2 left-2 h-7 w-9 rounded-lg bg-background font-medium text-xs shadow-menu pointer-coarse:size-11" />
      {!product && (
        <div className="grid px-1.5 pb-1.5">
          <Remove {...props} />
        </div>
      )}
    </>
  )
}
