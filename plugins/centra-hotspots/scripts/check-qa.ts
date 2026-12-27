// Checks with the real products of a Centra QA store, through both of its APIs,
// that the code that stores copy gives the look that the plugin shows. It only
// reads, and its output can go in a pull request: it has nothing of the store.
// Usage: bun run check:qa [--ids], which also prints the IDs of what is wrong.
import {
  type Catalogue,
  createCheckoutCatalogue,
  createStorefrontCatalogue,
} from 'sb-centra-client'
import { createRequest as createCheckoutRequest } from '../../../packages/sb-centra-client/src/checkout/request.ts'
import { TypedDocumentString } from '../../../packages/sb-centra-client/src/storefront/generated/graphql.ts'
import { createRequest as createStorefrontRequest } from '../../../packages/sb-centra-client/src/storefront/request.ts'
import {
  CheckError,
  type Connection,
  differentIds,
  forEach,
  isSame,
  mix,
  NOT_IN_CENTRA,
  type Problem,
  readConnections,
  runCheck,
  tryRequest,
} from '../../../scripts/qa.ts'
import { readLook as readInPlugin } from '../src/look'
import { readLook } from '../store/look'
import * as inCheckout from '../store/look-checkout'
import * as inStorefront from '../store/look-storefront'

/** What is compared: the look with the IDs of its products. */
type Shown = ReturnType<typeof readLook<{ id: number | string }>>

type Api = {
  name: string
  catalogue: Catalogue
  /** Asks for the products as the README says. Returns the look of the store. */
  read: (saved: unknown) => Promise<Shown>
}

export const storefront = (connection: Connection): Api => {
  const send = createStorefrontRequest(connection)
  const request = (query: string, variables: object) =>
    send(new TypedDocumentString<object, object>(query), variables)
  return {
    name: 'Storefront API',
    catalogue: createStorefrontCatalogue(connection),
    read: async (saved) =>
      readLook(
        saved,
        await inStorefront.readProducts(saved, request as inStorefront.Request),
      ),
  }
}

export const checkout = (connection: Connection): Api => {
  const send = createCheckoutRequest(connection)
  const request = (path: string, body: object) =>
    // The plugin reads every market too. A store sends the shopper's.
    send(path, { ...body, market: 'all', pricelist: 'all' })
  return {
    name: 'Checkout API',
    catalogue: createCheckoutCatalogue(connection),
    read: async (saved) =>
      readLook(
        saved,
        await inCheckout.readProducts(saved, request as inCheckout.Request),
      ),
  }
}

/** What a story can have. The last product is in no point. */
const fieldsOf = (ids: number[]) => {
  const mixed = mix(ids)
  const placed = mixed.slice(0, -1)
  const look = {
    format: 1,
    view: 'points',
    image: { id: 1, filename: 'https://example.com/look.jpg' },
    products: mixed.map((id) => ({ id })),
    points: [
      { x: 24.5, y: 61, products: placed.toReversed() },
      { x: 70, y: 40, products: placed.slice(0, 1) },
    ],
  }
  const missing = { x: 1, y: 2, products: [NOT_IN_CENTRA] }
  return {
    'nothing saved': undefined,
    'no products': { ...look, products: [], points: [] },
    'a mixed order': look,
    'the view of the list': { ...look, view: 'list' },
    'missing and repeated products': {
      ...look,
      products: [{ id: NOT_IN_CENTRA }, ...look.products, ...look.products],
      points: [
        missing,
        ...look.points,
        { x: 3, y: 4, products: [...placed, NOT_IN_CENTRA, ...placed] },
      ],
    },
    'products that only the points have': { ...look, products: [] },
    // The plugin shows nothing of these.
    'a wrong product': { ...look, products: [...look.products, null] },
    'a wrong point': { ...look, points: [...look.points, null] },
    'a newer format': { ...look, format: 2 },
  }
}

/** Every list of a look one after the other, each one with its place. */
const listsOf = (look: Shown) =>
  look && [
    { place: look.view, ids: look.products.map(({ id }) => Number(id)) },
    ...look.points.map(({ x, y, products }) => ({
      place: [x, y],
      ids: products.map(({ id }) => Number(id)),
    })),
  ]

/**
 * Compares the store with the plugin when a look has these products. `known` are
 * the ones that the plugin gets from Centra: it marks the others as missing.
 */
export const checkLook = async (
  { name, read }: Pick<Api, 'name' | 'read'>,
  ids: number[],
  known: ReadonlySet<number>,
): Promise<Problem[]> => {
  const inPlugin = (saved: unknown): Shown => {
    const look = readInPlugin(saved)
    if (typeof look !== 'object' || !look) return null
    const find = (ids: number[]) =>
      ids.filter((id) => known.has(id)).map((id) => ({ id }))
    return {
      ...look,
      products: find(look.products.map(({ id }) => id)),
      points: look.points
        .map((point) => ({ ...point, products: find(point.products) }))
        .filter(({ products }) => products.length > 0),
    }
  }
  const problems: Problem[] = []
  const add = (ids: number[], problem: string) =>
    problems.push(...ids.map((id) => ({ id, problem: `${name}: ${problem}` })))
  for (const [field, saved] of Object.entries(fieldsOf(ids))) {
    const answer = await tryRequest(() => read(saved))
    if ('problem' in answer) {
      add(ids, answer.problem)
      continue
    }
    const inStore = listsOf(answer.result)
    const seen = listsOf(inPlugin(saved))
    if (isSame(inStore, seen)) continue
    const lists = Math.max(inStore?.length ?? 0, seen?.length ?? 0)
    const different = Array.from({ length: lists }, (_, at) =>
      differentIds(inStore?.[at]?.ids ?? [], seen?.[at]?.ids ?? []),
    ).flat()
    add(
      // The products can be the same ones in another place.
      different.length > 0 ? [...new Set(different)] : ids,
      `the store and the plugin differ in a look with ${field}`,
    )
  }
  return problems
}

/** Enough for several requests of the Storefront API. */
const MOST_IN_A_LOOK = 250

const checkApi = async (api: Api): Promise<Problem[]> => {
  const readPage = (page: number) =>
    api.catalogue.products({ page, limit: 100 })
  const first = await readPage(1)
  const others = Array.from({ length: first.lastPage - 1 }, (_, at) => at + 2)
  const pages = [first, ...(await forEach(others, readPage))]
  const ids = [
    ...new Set(pages.flatMap(({ items }) => items.map(({ id }) => id))),
  ]
  // One is unplaced, and a point needs two to have an order.
  if (ids.length < 3) {
    throw new CheckError(
      `The ${api.name} has no products to order, so they weren't checked`,
    )
  }
  const problems: Problem[] = []
  for (let from = 0; from < ids.length; from += MOST_IN_A_LOOK) {
    const some = ids.slice(from, from + MOST_IN_A_LOOK)
    const { items } = await api.catalogue.productsById(some)
    const known = new Set(items.map(({ id }) => id))
    problems.push(...(await checkLook(api, some, known)))
  }
  return problems
}

export const check = async (
  env: Record<string, string | undefined>,
): Promise<Problem[]> => {
  const settings = readConnections(env)
  const found = await Promise.all([
    checkApi(storefront(settings.storefront)),
    checkApi(checkout(settings.checkout)),
  ])
  return found.flat()
}

if (import.meta.main) {
  await runCheck(
    () => check(process.env),
    'With the products of QA, the store has the look of the plugin in the Storefront API and in the Checkout API',
  )
}
