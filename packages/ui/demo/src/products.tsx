import { cn } from 'cn'
import { GripVerticalIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#components/button'
import { type Bundle, type Item, labelOf } from './data'
import { useDemo } from './demo-context'
import { MissingMark, MissingReason, NewMark, NotSoldIn } from './marks'
import { Picture } from './picture'
import { placeIn, useSortableItem } from './sorting'

export type ProductProps = {
  bundle: Bundle
  section: number
  item: Item
  index: number
  /** How many products its section has. */
  total: number
  /** Moves it to the position that was typed, counted from 1. */
  onPlace: (id: number, position: number) => void
}

type PositionProps = {
  item: Item
  position: number
  onPlace: ProductProps['onPlace']
  className: string
}

/** The number of a product is also a field: type where it goes. */
function Position({ item, position, onPlace, className }: PositionProps) {
  const [typed, setTyped] = useState<string | null>(null)
  const commit = () => {
    if (typed) onPlace(item.id, Number(typed))
    setTyped(null)
  }
  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        commit()
      }}
    >
      <input
        data-position={item.id}
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Position of ${labelOf(item)}`}
        value={typed ?? position}
        onFocus={(event) => event.target.select()}
        onChange={(event) =>
          setTyped(event.target.value.replace(/\D/g, '').slice(0, 3))
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || typed === null) return
          event.stopPropagation()
          setTyped(null)
        }}
        className="size-full rounded-lg border border-transparent bg-transparent pointer-coarse:text-base text-center tabular-nums transition-[border-color] duration-150 hover:border-input focus:text-foreground focus:outline-2 focus:outline-ring"
      />
    </form>
  )
}

function Details({ item }: { item: Item }) {
  const { product } = item
  return (
    <>
      <span className="line-clamp-2">
        {product?.name ?? `Product ${item.id}`}
      </span>
      <span className="block text-pretty text-muted-foreground text-xs tabular-nums">
        {product ? `${product.variant}, ${product.number}` : <MissingReason />}
      </span>
    </>
  )
}

function Remove({
  bundle,
  section,
  item,
}: Omit<ProductProps, 'onPlace' | 'index' | 'total'>) {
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

export function ProductRow(props: ProductProps) {
  const { item, index, total, onPlace } = props
  const { product } = item
  const { ref, handleRef, isDragging, position } = useSortableItem(
    item.id,
    index,
  )
  return (
    <li
      ref={ref}
      className={cn(
        'flex min-h-14 flex-wrap items-center gap-1 @max-xs:gap-x-0.5 border-b bg-background py-1.5 pr-4 pl-1 @sm:flex-nowrap @sm:gap-2 @3xl:pr-6 @3xl:pl-3',
        isDragging && 'rounded-lg border-transparent shadow-lift',
      )}
    >
      <button
        ref={handleRef}
        type="button"
        aria-label={`Move ${labelOf(item)}, ${placeIn(position, total)}`}
        className={cn(
          'grid h-10 w-8 shrink-0 touch-none place-items-center rounded-lg text-faint transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:size-11',
          isDragging ? 'cursor-grabbing!' : 'cursor-grab!',
        )}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <Position
        item={item}
        position={position}
        onPlace={onPlace}
        className="h-8 w-10 shrink-0 pointer-coarse:size-11 text-muted-foreground"
      />
      <Picture
        product={product}
        className="mr-1 size-10"
      />
      <div className="min-w-0 flex-1">
        <Details item={item} />
        <NotSoldIn markets={product?.notIn} />
        {!product && (
          <span className="mt-1 flex @3xl:hidden @max-xs:*:px-1 @max-xs:[&_svg]:hidden">
            <MissingMark />
          </span>
        )}
      </div>
      {/* On a phone, Storyblok's modal has no room for this next to the name. */}
      <div className="flex items-center gap-2 @max-sm:w-full @max-sm:pl-32 @max-sm:pointer-coarse:pl-36 @max-xs:pl-30.5 @max-xs:pointer-coarse:pl-34.5">
        {item.state === 'new' && <NewMark />}
        {product ? (
          <span className="text-muted-foreground tabular-nums @sm:w-16 @sm:text-right">
            {product.price}
          </span>
        ) : (
          <>
            <span className="mr-1 hidden @3xl:flex">
              <MissingMark />
            </span>
            <Remove {...props} />
          </>
        )}
      </div>
    </li>
  )
}

export function ProductCard(props: ProductProps) {
  const { item, index, total, onPlace } = props
  const { product } = item
  const { ref, handleRef, isDragging, position } = useSortableItem(
    item.id,
    index,
  )
  return (
    <li
      ref={ref}
      className={cn(
        'relative flex flex-col rounded-lg bg-background',
        isDragging && 'shadow-lift',
      )}
    >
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
            product={product}
            className="aspect-square w-full rounded-lg"
          />
          <span className="absolute top-2 right-2 flex">
            {item.state === 'new' && <NewMark />}
          </span>
          <span className="absolute inset-x-2 bottom-2 flex">
            {!product && <MissingMark />}
          </span>
        </span>
        <span className="grid gap-0.5 px-1.5 py-2">
          <Details item={item} />
          {product && (
            <span className="text-muted-foreground text-xs tabular-nums">
              {product.price}
            </span>
          )}
          <NotSoldIn markets={product?.notIn} />
        </span>
        <span className="sr-only">, {placeIn(position, total)}</span>
      </button>
      <Position
        item={item}
        position={position}
        onPlace={onPlace}
        className="absolute top-2 left-2 h-7 w-9 rounded-lg bg-background pointer-coarse:h-11 pointer-coarse:w-11 font-medium text-xs shadow-menu"
      />
      {!product && (
        <div className="grid px-1.5 pb-1.5">
          <Remove {...props} />
        </div>
      )}
    </li>
  )
}
