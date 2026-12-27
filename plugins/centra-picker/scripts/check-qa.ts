// Checks with the real items of a Centra QA store, through both of its APIs, that
// the code that stores copy gives what the plugin shows, in its order. It only
// reads, and its output can go in a pull request: it has nothing of the store.
// Usage: bun run check:qa [--ids], which also prints the IDs of what is wrong.
import {
  type Catalogue,
  createCheckoutCatalogue,
  createStorefrontCatalogue,
  type Page,
} from 'sb-centra-client'
import { FACTS, TYPES } from 'ui/lib/item-types'
import { createRequest as createCheckoutRequest } from '../../../packages/sb-centra-client/src/checkout/request.ts'
import { TypedDocumentString } from '../../../packages/sb-centra-client/src/storefront/generated/graphql.ts'
import { createRequest as createStorefrontRequest } from '../../../packages/sb-centra-client/src/storefront/request.ts'
import {
  CheckError,
  type Connection,
  forEach,
  isSame,
  mix,
  NOT_IN_CENTRA,
  type Problem,
  readConnections,
  runCheck,
  tryRequest,
} from '../../../scripts/qa.ts'
import { readSelection } from '../src/saved-selection'
import type { Type } from '../store/picked-items'
import * as inCheckout from '../store/requests-checkout'
import * as inStorefront from '../store/requests-storefront'

type Api = {
  name: string
  catalogue: Catalogue
  /** Asks for what is picked as the README says. Returns the IDs that the store shows. */
  read: (saved: unknown, type: Type) => Promise<number[]>
}

export const storefront = (connection: Connection): Api => {
  const send = createStorefrontRequest(connection)
  const request: inStorefront.Request = (query, variables) =>
    send(new TypedDocumentString(query), variables)
  return {
    name: 'Storefront API',
    catalogue: createStorefrontCatalogue(connection),
    read: async (saved, type) =>
      (await inStorefront.readPicked(saved, type, request)).map(({ id }) => id),
  }
}

export const checkout = (connection: Connection): Api => {
  const send = createCheckoutRequest(connection)
  const request = (path: string, body?: object) =>
    // The plugin reads every market too. A store sends the shopper's.
    send(
      path,
      path === 'products'
        ? { ...body, market: 'all', pricelist: 'all' }
        : body && { ...body },
    )
  return {
    name: 'Checkout API',
    catalogue: createCheckoutCatalogue(connection),
    read: async (saved, type) =>
      (
        await inCheckout.readPicked(saved, type, request as inCheckout.Request)
      ).map((item) => Number(item[type])),
  }
}

/** What a story can have. */
const fieldsOf = (type: Type, ids: number[]) => {
  const field = (ids: unknown[]) => ({
    format: 1,
    type,
    items: ids.map((id) => ({ id })),
  })
  const mixed = field(mix(ids))
  return {
    'nothing saved': undefined,
    'nothing picked': field([]),
    'a mixed order': mixed,
    'missing and repeated items': field([
      NOT_IN_CENTRA,
      ...ids.toReversed(),
      ...ids,
    ]),
    // The plugin shows nothing of these as items of this type.
    'a wrong item': { ...mixed, items: [...mixed.items, null] },
    'IDs that are texts': field(ids.map(String)),
    'another type': { ...mixed, type: TYPES.find((one) => one !== type) },
    'a newer format': { ...mixed, format: 2 },
  }
}

/**
 * The ones that only one of them has or, when both have the same, the moved and
 * the repeated ones. Two lists that differ always have one.
 */
const differentIds = (some: number[], others: number[]) => {
  const placesOf = (id: number, ids: number[]) =>
    ids.flatMap((one, at) => (one === id ? [at] : []))
  const all = [...new Set([...some, ...others])]
  const inOne = all.filter((id) => some.includes(id) !== others.includes(id))
  return inOne.length > 0
    ? inOne
    : all.filter((id) => !isSame(placesOf(id, some), placesOf(id, others)))
}

/**
 * Compares the store with the plugin when these items are picked. `known` are
 * the ones that the plugin gets from Centra: it marks the others as missing.
 */
export const checkSelection = async (
  { name, read }: Pick<Api, 'name' | 'read'>,
  type: Type,
  ids: number[],
  known: ReadonlySet<number>,
): Promise<Problem[]> => {
  const inPlugin = (saved: unknown) => {
    const selection = readSelection(saved)
    return typeof selection === 'object' && selection.type === type
      ? selection.items.map(({ id }) => id).filter((id) => known.has(id))
      : []
  }
  const problems: Problem[] = []
  const add = (ids: number[], problem: string) =>
    problems.push(...ids.map((id) => ({ id, problem: `${name}: ${problem}` })))
  for (const [field, saved] of Object.entries(fieldsOf(type, ids))) {
    const answer = await tryRequest(() => read(saved, type))
    if ('problem' in answer) {
      add(ids, answer.problem)
      continue
    }
    const seen = inPlugin(saved)
    if (!isSame(answer.result, seen)) {
      add(
        differentIds(answer.result, seen),
        `the store and the plugin differ in the ${FACTS[type].many} with ${field}`,
      )
    }
  }
  return problems
}

/** How the plugin reads each type: all of it to pick from, and what is picked. */
const READERS = {
  product: ['products', 'productsById'],
  category: ['categories', 'categoriesById'],
  brand: ['brands', 'brandsById'],
  collection: ['collections', 'collectionsById'],
} as const

/** Enough for several requests of each API. */
const MOST_PICKED = 250

const checkType = async (api: Api, type: Type): Promise<Problem[]> => {
  const [list, byId] = READERS[type]
  const readPage = (page: number): Promise<Page<{ id: number }>> =>
    api.catalogue[list]({ page, limit: 100 })
  const first = await readPage(1)
  const others = Array.from({ length: first.lastPage - 1 }, (_, at) => at + 2)
  const pages = [first, ...(await forEach(others, readPage))]
  const ids = [
    ...new Set(pages.flatMap(({ items }) => items.map(({ id }) => id))),
  ]
  if (ids.length < 2) {
    throw new CheckError(
      `The ${api.name} has no ${FACTS[type].many} to order, so they weren't checked`,
    )
  }
  const problems: Problem[] = []
  for (let from = 0; from < ids.length; from += MOST_PICKED) {
    const picked = ids.slice(from, from + MOST_PICKED)
    const { items } = await api.catalogue[byId](picked)
    const known = new Set(items.map(({ id }) => id))
    problems.push(...(await checkSelection(api, type, picked, known)))
  }
  return problems
}

export const check = async (
  env: Record<string, string | undefined>,
): Promise<Problem[]> => {
  const settings = readConnections(env)
  const checkApi = async (api: Api) => {
    const problems: Problem[] = []
    for (const type of TYPES) problems.push(...(await checkType(api, type)))
    return problems
  }
  const found = await Promise.all([
    checkApi(storefront(settings.storefront)),
    checkApi(checkout(settings.checkout)),
  ])
  return found.flat()
}

if (import.meta.main) {
  await runCheck(
    () => check(process.env),
    'With the products, categories, brands and collections of QA, the store has the selection of the plugin in the Storefront API and in the Checkout API',
  )
}
