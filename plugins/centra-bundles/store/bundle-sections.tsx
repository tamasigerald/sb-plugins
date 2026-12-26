import { orderSections } from './order-sections'

type Props = {
  orders: unknown
  item: {
    id: number
    bundle: {
      sections: { id: number; items: { id: number; name: string }[] }[]
    } | null
  }
}

export function BundleSections({ orders, item }: Props) {
  const sections = orderSections(orders, item.id, item.bundle?.sections ?? [])
  return sections.map((section) => (
    <ul key={section.id}>
      {section.items.map((product) => (
        <li key={product.id}>{product.name}</li>
      ))}
    </ul>
  ))
}
