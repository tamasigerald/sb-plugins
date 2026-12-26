type Id = number | string
type Section =
  | { id: Id; items: readonly { id: Id }[] } // Storefront API
  | { section: Id; products?: readonly Id[] } // Checkout API

type SectionOrder = { id: number; products: number[] }
type BundleOrder = { id: number; sections: SectionOrder[] }

const isId = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) > 0

const isListOf = (value: unknown, isRight: (item: unknown) => boolean) =>
  Array.isArray(value) && value.every((item) => isRight(item))

const isSection = (value: unknown) =>
  isId(Object(value).id) && isListOf(Object(value).products, isId)

const isBundle = (value: unknown) =>
  isId(Object(value).id) && isListOf(Object(value).sections, isSection)

/** The bundles of the field, or none when anything in it is wrong. */
function read(saved: unknown): BundleOrder[] {
  const { format, bundles } = Object(saved)
  return format === 1 && isListOf(bundles, isBundle) ? bundles : []
}

const findById = <T extends { id: number }>(list: T[] | undefined, id: Id) =>
  list?.find((one) => String(one.id) === String(id))

/** The items whose ID isn't saved go to the end, as Centra has them. */
function sort<T>(
  items: readonly T[],
  saved: number[] | undefined,
  idOf: (item: T) => Id,
) {
  const ids = (saved ?? []).map(String)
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
  const order = findById(read(saved), bundleId)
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
