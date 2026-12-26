import { orderSections } from './order-sections'

type Id = number | string
type Answer<P> = {
  bundle: {
    product: Id
    bundleInfo: {
      sections: { section: Id; quantity: number; products?: Id[] }[]
    }
  }
  sectionProducts: P[]
}

export function sectionsOf<P extends { product: Id }>(
  orders: unknown,
  { bundle, sectionProducts }: Answer<P>,
) {
  const byId = new Map(sectionProducts.map((one) => [String(one.product), one]))
  return orderSections(orders, bundle.product, bundle.bundleInfo.sections).map(
    (section) => ({
      ...section,
      products: (section.products ?? []).flatMap(
        (id) => byId.get(String(id)) ?? [],
      ),
    }),
  )
}
