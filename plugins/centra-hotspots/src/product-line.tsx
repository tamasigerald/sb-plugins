import type { ReactNode } from 'react'
import { LoadingProduct, ProductRow } from 'ui/components/product-row'
import { productOf, type Row } from 'ui/lib/item-rows'

type Props = {
  row: Row
  /** Whether the data that isn't here is on its way. */
  isLoading: boolean
  hasPrice: boolean
  /** Of a missing one. */
  hasReason?: boolean
  under?: ReactNode
}

/** A product of the look. It measures itself, wherever it is. */
export function ProductLine({
  row,
  isLoading,
  hasPrice,
  hasReason,
  under,
}: Props) {
  return (
    <span className="@container block min-w-0 flex-1">
      {isLoading && row.item === undefined ? (
        <LoadingProduct
          name={row.saved.name}
          hasPrice={hasPrice}
          under={under}
        />
      ) : (
        <ProductRow
          {...productOf('product', row)}
          hasReason={hasReason}
          under={under}
        />
      )}
    </span>
  )
}
