import { orderSections } from './order-sections'

type Section = { id: number; items: { id: number }[] }
type Item<S> = { id: number; bundle: { sections: S[] } | null }

export function orderWithFields<S extends Section>(
  general: unknown,
  campaign: unknown,
  item: Item<S>,
) {
  const centras = item.bundle?.sections ?? []
  const ordered = orderSections(general, item.id, centras)
  return orderSections(campaign, item.id, ordered)
}
