import { Button } from 'ui/components/button'
import { ProductCard } from 'ui/components/product-card'
import { ProductRow } from 'ui/components/product-row'
import { SortableHandle, SortablePosition } from 'ui/components/sortable-list'
import { detailOf } from 'ui/lib/product-details'
import { type Item, labelOf, nameOf } from './bundle-items'

type Props = {
  item: Item
  /** What the option `show` adds to each product. */
  show: string[]
  onRemove: () => void
}

/** What a row and a card show. */
const toProduct = ({ item, show, onRemove }: Props) => {
  const { product, isNew } = item
  const common = { name: nameOf(item) }
  if (!product) {
    return {
      ...common,
      mark: 'missing',
      children: (
        <Button
          variant="outline"
          aria-label={`Remove ${labelOf(item)}`}
          onClick={onRemove}
        >
          Remove
        </Button>
      ),
    } as const
  }
  return {
    ...common,
    detail: detailOf(product, show),
    picture: product.picture?.url,
    price: product.price?.formatted,
    mark: isNew ? 'new' : undefined,
    notSoldIn: product.hiddenInMarkets?.map(({ name }) => name),
  } as const
}

export function BundleRow(props: Props) {
  return (
    <>
      {/* Where it is wider than its dots, they stay under the name of the section. */}
      <SortableHandle className="pointer-coarse:pr-3.5" />
      <SortablePosition />
      <ProductRow {...toProduct(props)} />
    </>
  )
}

export function BundleCard(props: Props) {
  return <ProductCard {...toProduct(props)} />
}
