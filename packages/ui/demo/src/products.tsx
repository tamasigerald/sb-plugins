import { Button } from '#components/button'
import { ProductCard } from '#components/product-card'
import { ProductRow } from '#components/product-row'
import { SortableHandle, SortablePosition } from '#components/sortable-list'
import { type Bundle, detailOf, type Item, labelOf, nameOf } from './data'
import { useDemo } from './demo-context'

type Props = { bundle: Bundle; section: number; item: Item }

function Remove({ bundle, section, item }: Props) {
  const { removeProduct } = useDemo()
  return (
    <Button
      variant="outline"
      aria-label={`Remove ${labelOf(item)}`}
      onClick={() => removeProduct(bundle, section, item.id)}
    >
      Remove
    </Button>
  )
}

/** What a row and a card show. */
const toProduct = (item: Item) => ({
  name: nameOf(item),
  detail: detailOf(item),
  picture: item.product?.picture,
  price: item.product?.price,
  mark: item.state === 'ok' ? undefined : item.state,
  notSoldIn: item.product?.notIn,
})

export function BundleRow(props: Props) {
  const { item } = props
  return (
    <>
      {/* Where it is wider than its dots, they stay under the name of the section. */}
      <SortableHandle className="pointer-coarse:pr-3.5" />
      <SortablePosition />
      <ProductRow {...toProduct(item)}>
        {item.state === 'missing' && <Remove {...props} />}
      </ProductRow>
    </>
  )
}

export function BundleCard(props: Props) {
  const { item } = props
  return (
    <ProductCard {...toProduct(item)}>
      {item.state === 'missing' && <Remove {...props} />}
    </ProductCard>
  )
}
