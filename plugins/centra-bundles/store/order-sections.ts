type Id = number | string
type Section =
  | { id: Id; items: readonly { id: Id }[] } // Storefront API
  | { section: Id; products?: readonly Id[] } // Checkout API

const findById = (list: unknown, id: Id) =>
  Array.isArray(list)
    ? list.find((one) => String(one?.id) === String(id))
    : undefined

/** The items whose ID isn't saved go to the end, as Centra has them. */
function sort<T>(items: readonly T[], saved: unknown, idOf: (item: T) => Id) {
  const ids = Array.isArray(saved) ? saved.map(String) : []
  const placeOf = (item: T) => {
    const place = ids.indexOf(String(idOf(item)))
    return place === -1 ? ids.length : place
  }
  return [...items].sort((a, b) => placeOf(a) - placeOf(b))
}

/** The sections of a bundle, with their products in the editor's order. */
export function orderSections<S extends Section>(
  saved: unknown,
  bundleId: Id,
  sections: readonly S[],
): S[] {
  const { format, bundles } = Object(saved)
  const order = format === 1 ? findById(bundles, bundleId) : undefined
  const savedOf = (id: Id) => findById(order?.sections, id)?.products
  return sections.map((section) =>
    'items' in section
      ? {
          ...section,
          items: sort(section.items, savedOf(section.id), ({ id }) => id),
        }
      : {
          ...section,
          products: sort(
            section.products ?? [],
            savedOf(section.section),
            (id) => id,
          ),
        },
  )
}
