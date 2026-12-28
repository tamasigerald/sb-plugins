import type { Category, Feature, Product } from 'sb-centra-client'
import type { Health } from 'sb-centra-proxy'
import type { CentraOptions } from './centra-options'
import { type Copies, type CopyName, FACTS, type ItemType } from './item-types'
import { MOST_ID, MOST_ITEMS } from './pages'
import { detailOf, detailsQuery } from './product-details'
import {
  type AskProxy,
  type CommonProblem,
  ProxyFailure,
  problemOf,
} from './proxy'
import { isId, readCopies, type SavedItem, type Selection } from './saved-items'

/** An item as an editor sees it, and what the option `save` can copy of it. */
export type Shown = {
  name: string
  /** Its name for a screen reader, with what tells it apart from another one. */
  label: string
  detail?: string
  picture?: string
  price?: string
  notSoldIn: string[]
  copies: Copies
}

/** What was read of each item, by `keyOf`. `null` when Centra didn't return it. */
export type Items = Readonly<Record<string, Shown | null>>
export type Supports = Partial<Record<Feature, boolean>>

export const keyOf = (type: ItemType, id: number) => `${type}/${id}`

export type Details = Pick<CentraOptions, 'show' | 'priceList'>

const isText = (value: unknown) => typeof value === 'string'

const showProduct = (product: Product, show: string[]): Shown => {
  const { name, variant, productNumber, uri, picture, price } = product
  return {
    name,
    label: `${name}, ${variant || productNumber}`,
    detail: detailOf(product, show),
    picture: picture?.url,
    price: price?.formatted,
    notSoldIn: product.hiddenInMarkets?.map((market) => market.name) ?? [],
    copies: { uri, name, productNumber },
  }
}

/** A category is seen with its path, and its own name is the last of it. */
const showNamed = ({
  name,
  uri,
}: {
  name: string | Category['name']
  uri: string
}): Shown => {
  const path = [name].flat()
  const text = path.join(' / ')
  return {
    name: text,
    label: text,
    notSoldIn: [],
    copies: { uri, name: path.at(-1) },
  }
}

const isProduct = (value: Partial<Product>) =>
  isText(value.name) && isText(value.productNumber) && isText(value.uri)

const isNamed = ({ name, uri }: { name?: unknown; uri?: unknown }) =>
  isText(uri) &&
  (isText(name) ||
    (Array.isArray(name) && name.length > 0 && name.every(isText)))

/** What isn't an item of this type comes from something that isn't the proxy. */
export const toShown = (
  type: ItemType,
  value: object,
  show: string[],
): Shown => {
  if (type === 'product' && isProduct(value))
    return showProduct(value as Product, show)
  if (type !== 'product' && isNamed(value)) return showNamed(value as Category)
  throw new ProxyFailure('url')
}

export const readItemsOf = (answer: unknown): ({ id: number } & object)[] => {
  const { items } = Object(answer)
  if (!Array.isArray(items) || !items.every((item) => isId(Object(item).id)))
    throw new ProxyFailure('url')
  return items
}

const readIds = async (
  ask: AskProxy,
  type: ItemType,
  ids: number[],
  { show, priceList, isFresh }: Details & { isFresh?: boolean },
): Promise<Items> => {
  const query =
    type === 'product'
      ? detailsQuery({ show, priceList })
      : new URLSearchParams()
  if (isFresh) query.set('fresh', 'true')
  const found: Record<string, Shown | null> = Object.fromEntries(
    ids.map((id) => [keyOf(type, id), null]),
  )
  // The proxy would refuse the others because of one that can't exist.
  const possible = ids.filter((id) => id <= MOST_ID)
  for (let start = 0; start < possible.length; start += MOST_ITEMS) {
    query.set('ids', possible.slice(start, start + MOST_ITEMS).join())
    const answer = await ask(`${FACTS[type].route}?${query}`)
    for (const item of readItemsOf(answer)) {
      found[keyOf(type, item.id)] = toShown(type, item, show)
    }
  }
  return found
}

const FEATURE_OF: Record<string, Feature | undefined> = {
  brand: 'brands',
  collection: 'collections',
  // Every connection has it.
  category: undefined,
}

/** The details that the connection has. The others are left out. */
export const supportedOf = (
  { show, priceList }: Details,
  supports: Supports,
): Details => ({
  show: show.filter((name) => {
    const feature = Object.hasOwn(FEATURE_OF, name)
      ? FEATURE_OF[name]
      : 'attributes'
    return !feature || supports[feature] !== false
  }),
  priceList: supports.prices === false ? undefined : priceList,
})

export type Question = {
  type: ItemType
  /** The ones that aren't known yet, or all of them for fresh data. */
  ids: number[]
  /** Asks Centra again, and not what the proxy remembers. */
  isFresh?: boolean
} & Details

export type Answer = {
  items: Items
  /** Nothing, when nobody could tell. */
  supports?: Supports
  /** Why the items aren't there, unless `supports` says it of their type. */
  problem?: CommonProblem
}

const readSupports = async (ask: AskProxy): Promise<Supports | undefined> => {
  try {
    return ((await ask('health')) as Partial<Health>).supports ?? undefined
  } catch {
    // What else is asked says why, and this alone keeps nobody from working.
    return undefined
  }
}

const readItems = async (
  ask: AskProxy,
  { type, ids, isFresh, ...details }: Question,
  health: Promise<Supports | undefined>,
): Promise<Items> => {
  if (ids.every((id) => id > MOST_ID)) {
    // Something that every connection has, to know if the editor has access.
    readItemsOf(await ask('categories?limit=1'))
    return readIds(ask, type, ids, details)
  }
  try {
    return await readIds(ask, type, ids, { ...details, isFresh })
  } catch (reason) {
    if (problemOf(reason) !== 'unsupported' || type !== 'product') throw reason
    const supports = await health
    // Without the health, nobody knows which detail it is.
    const rest = supports ? supportedOf(details, supports) : { show: [] }
    return readIds(ask, type, ids, { ...rest, isFresh })
  }
}

/** Reads the items, and what the connection supports. It never fails. */
export const readCatalogue = async (
  ask: AskProxy,
  question: Question,
): Promise<Answer> => {
  const { type, ids } = question
  const health = readSupports(ask)
  // Every connection has the types without a feature, so it is never the type.
  const feature = ids.some((id) => id <= MOST_ID)
    ? FACTS[type].feature
    : undefined
  /** The items say it of their own type, also when the health fails. */
  const readWith = async (has: boolean) =>
    feature ? { ...(await health), [feature]: has } : health
  try {
    const items = await readItems(ask, question, health)
    return { items, supports: await readWith(true) }
  } catch (reason) {
    const problem = problemOf(reason)
    if (problem !== 'unsupported')
      return { items: {}, supports: await health, problem }
    return {
      items: {},
      supports: await readWith(false),
      problem: feature ? undefined : 'failed',
    }
  }
}

/**
 * The items of a selection as they are saved: with the copies that the installer
 * asks for and the type has. What isn't known now keeps the copy that it had, and
 * so does everything when the option `save` is wrong.
 */
export const withCopies = (
  { type, items }: Required<Selection>,
  save: CopyName[] | undefined,
  find: (id: number) => Shown | null | undefined,
): SavedItem[] => {
  if (!save) return items
  const names = FACTS[type].copies.filter((name) => save.includes(name))
  return items.map((item) => {
    const { copies }: { copies: Copies } = find(item.id) ?? { copies: item }
    const kept = names.flatMap((name) => {
      const copy = copies[name]
      return copy === undefined ? [] : [[name, copy]]
    })
    return { id: item.id, ...Object.fromEntries(kept) }
  })
}

/**
 * How many items have an old copy in the story: Centra gave the item, and one of
 * the copies that `withCopies` would save isn't the same there, or isn't there.
 */
export const countOldCopies = (
  { type, items }: Required<Selection>,
  save: CopyName[] | undefined,
  find: (id: number) => Shown | null | undefined,
) => {
  const names = FACTS[type].copies.filter((name) => save?.includes(name))
  return items.filter((item) => {
    const copies = find(item.id)?.copies
    return copies && names.some((name) => copies[name] !== item[name])
  }).length
}

/** The types that an editor can be offered, as far as anyone knows. */
export const offeredOf = <Type extends ItemType>(
  types: readonly Type[],
  supports: Supports = {},
) =>
  types.filter((type) => {
    const { feature } = FACTS[type]
    return !feature || supports[feature] !== false
  })

/** What the page before left. Every plugin of the space can write there. */
export const readLeftItems = (value: unknown): Items | undefined => {
  if (typeof value !== 'object' || value === null) return undefined
  const isOptionalText = (text: unknown) => text === undefined || isText(text)
  const isShown = (item: unknown) => {
    if (item === null) return true
    const { name, label, detail, picture, price, notSoldIn, copies } =
      Object(item)
    return (
      isText(name) &&
      isText(label) &&
      [detail, picture, price].every(isOptionalText) &&
      Array.isArray(notSoldIn) &&
      notSoldIn.every(isText) &&
      readCopies(Object(copies)) !== undefined
    )
  }
  return Object.values(value).every(isShown) ? (value as Items) : undefined
}
