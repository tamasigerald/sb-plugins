/** What a story saves. ADR 1 and ADR 3 explain it: IDs only, and a format number. */
export type SavedOrders = { format: 1; bundles: BundleOrder[] }
export type BundleOrder = { id: number; sections: SectionOrder[] }
/** The IDs of the products, in the editor's order. Missing ones keep their place. */
export type SectionOrder = { id: number; products: number[] }

export const FORMAT = 1

/** Why saved data can't be used: it isn't ours, or a newer version wrote it. */
export type SavedProblem = 'unreadable' | 'newer'

/**
 * By each older format, how to turn its data into the next one. Format 1 is the
 * first, so there is none yet.
 */
export type Conversions = Readonly<Record<number, (older: object) => unknown>>
const CONVERSIONS: Conversions = {}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isId = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0

/** `undefined` when any of the items is wrong, because none may be lost. */
const readAll = <Item>(
  value: unknown,
  read: (item: unknown) => Item | undefined,
): Item[] | undefined => {
  if (!Array.isArray(value)) return undefined
  const items = value.map(read)
  return items.every((item) => item !== undefined) ? items : undefined
}

/** The first of each ID: a bundle or a section that is twice has one order. */
const once = <Item extends { id: number }>(items: Item[]) =>
  items.filter(
    ({ id }, index) => items.findIndex((one) => one.id === id) === index,
  )

const readSection = (value: unknown): SectionOrder | undefined => {
  if (!isObject(value) || !isId(value.id)) return undefined
  const products = readAll(value.products, (id) => (isId(id) ? id : undefined))
  return products && { id: value.id, products: [...new Set(products)] }
}

const readBundle = (value: unknown): BundleOrder | undefined => {
  if (!isObject(value) || !isId(value.id)) return undefined
  const sections = readAll(value.sections, readSection)
  return sections && { id: value.id, sections: once(sections) }
}

/** Storyblok gives nothing, or an empty text, for a field that was never saved. */
const isNothing = (content: unknown) =>
  content === undefined || content === null || content === ''

/**
 * Reads what the story has. It changes nothing there: older data is converted
 * only here, and it is saved in the new format when the editor changes something.
 */
export const readSavedOrders = (
  content: unknown,
  conversions: Conversions = CONVERSIONS,
): SavedOrders | SavedProblem => {
  if (isNothing(content)) return { format: FORMAT, bundles: [] }

  let data = content
  while (isObject(data) && typeof data.format === 'number') {
    if (data.format === FORMAT) {
      const bundles = readAll(data.bundles, readBundle)
      return bundles ? { format: FORMAT, bundles: once(bundles) } : 'unreadable'
    }
    if (data.format > FORMAT) return 'newer'
    const { format } = data
    const next = conversions[format]?.(data)
    // A conversion that doesn't go forward would never end.
    if (!isObject(next) || !(Number(next.format) > format)) break
    data = next
  }
  return 'unreadable'
}
