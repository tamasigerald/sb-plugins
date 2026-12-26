// Checks with the real bundles of a Centra QA store, through both of its APIs,
// that the code that stores copy gives the order that the editor sees. It only
// reads, and its output can go in a pull request: it has nothing of the store.
// Usage: bun run check:qa [--ids], which also prints the IDs of what is wrong.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type Catalogue,
  CatalogueError,
  createCheckoutCatalogue,
  createStorefrontCatalogue,
  type Section,
} from 'sb-centra-client'
import { itemsOf } from '../src/bundle-items'
import { readSavedOrders } from '../src/saved-orders'
import { sectionsOf } from '../store/checkout'
import { orderSections } from '../store/order-sections'

/** The IDs of each section and of its products. */
type Order = { id: number; products: number[] }[]
type Bundle = { id: number; sections: Section[] }
type Api = {
  name: string
  catalogue: Catalogue
  /** Asks for a bundle as the README says. Returns what the store shows with a field. */
  read: (id: number) => Promise<(saved: unknown) => Order>
}
type Connection = { endpoint: string; token: string }

/** Its message has nothing of the store, so it can be printed. */
export class CheckError extends Error {}

/** Refuses what isn't QA, because this must never read from production. */
export const readConnection = (
  env: Record<string, string | undefined>,
  prefix: string,
): Connection => {
  const endpoint = env[`${prefix}_ENDPOINT`]
  const token = env[`${prefix}_TOKEN`]
  if (!endpoint || !token) {
    throw new CheckError(
      `${prefix}_ENDPOINT and ${prefix}_TOKEN have to be in .env. See .env.example`,
    )
  }
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined
  if (url?.protocol !== 'https:') {
    throw new CheckError(`${prefix}_ENDPOINT must start with https://`)
  }
  if (!/qa([.-]|$)/.test(url.hostname)) {
    throw new CheckError(
      `${prefix}_ENDPOINT isn't an address of QA: no part of its host ends in "qa"`,
    )
  }
  return { endpoint, token }
}

/** Never says what Centra answered, because it can repeat the token. */
const post = async (
  url: string,
  { token }: Connection,
  body: object,
  headers?: Record<string, string>,
) => {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return await response.json()
  } catch {
    // The same as an answer that isn't right.
  }
  throw new CheckError('Centra refused the request of the README')
}

const README = join(import.meta.dirname, '../README.md')
const readQuery = () =>
  /```graphql\n(.+?)```/s.exec(readFileSync(README, 'utf8'))?.[1]

const storefront = (connection: Connection): Api => ({
  name: 'Storefront API',
  catalogue: createStorefrontCatalogue(connection),
  read: async (id) => {
    const query = readQuery()
    const answer = await post(connection.endpoint, connection, {
      query,
      variables: { id },
    })
    const item = answer.data?.displayItem
    if (!item?.bundle) throw new CheckError("The README's query has no bundle")
    return (saved) =>
      orderSections<{ id: number; items: { id: number }[] }>(
        saved,
        item.id,
        item.bundle.sections,
      ).map((one) => ({ id: one.id, products: one.items.map(({ id }) => id) }))
  },
})

const checkout = (connection: Connection): Api => ({
  name: 'Checkout API',
  catalogue: createCheckoutCatalogue(connection),
  read: async (id) => {
    const url = `${connection.endpoint.replace(/\/+$/, '')}/bundles/${id}`
    const answer = await post(
      url,
      connection,
      // The plugin reads every market too. A store sends the shopper's.
      { includeSectionProducts: true, market: 'all', pricelist: 'all' },
      // Without it, Centra creates a shopper's session.
      { 'API-token': 'none' },
    )
    return (saved) =>
      sectionsOf(saved, answer).map(({ section, products }) => ({
        id: Number(section),
        products: products.map(({ product }) => Number(product)),
      }))
  },
})

const isSame = (one: unknown, other: unknown) =>
  JSON.stringify(one) === JSON.stringify(other)

const NOT_IN_CENTRA = 999_999_999

/** Changes a list always in the same way, so that a failure can be repeated. */
const mix = (ids: number[]) =>
  ids.toSorted((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101) || b - a)

/** What a story can have, for every bundle of the store. */
const fieldsOf = (bundles: Bundle[]) => {
  const field = (change: (ids: number[]) => unknown[], moved = 0) => ({
    format: 1,
    bundles: bundles.map(({ id, sections }) => ({
      id,
      sections: sections.map((section) => ({
        id: section.id + moved,
        products: change(section.products.map((product) => product.id)),
      })),
    })),
  })
  const reversed = field((ids) => ids.toReversed())
  return {
    right: {
      'nothing saved': undefined,
      'a reversed order': reversed,
      'a mixed order': field(mix),
      'new products': field((ids) => mix(ids).slice(ids.length / 2)),
      'missing products': field((ids) => [NOT_IN_CENTRA, ...ids.toReversed()]),
      'replaced sections': field((ids) => ids.toReversed(), NOT_IN_CENTRA),
    },
    // Only the last entry is wrong, and it has to leave every bundle as it is.
    wrong: {
      'a wrong bundle': { ...reversed, bundles: [...reversed.bundles, null] },
      'IDs that are texts': field((ids) => ids.toReversed().map(String)),
      'a newer format': { ...reversed, format: 2 },
    },
  }
}

const asCentra = (sections: Section[]): Order =>
  sections.map(({ id, products }) => ({
    id,
    products: products.map((product) => product.id),
  }))

/** The fields with which the store doesn't show what the editor sees. */
export const findDifferences = (
  bundle: Bundle,
  bundles: Bundle[],
  inStore: (saved: unknown) => Order,
): string[] => {
  const { right, wrong } = fieldsOf(bundles)
  const inPlugin = (saved: unknown): Order | undefined => {
    const orders = readSavedOrders(saved)
    if (typeof orders !== 'object') return undefined
    const order = orders.bundles.find(({ id }) => id === bundle.id)
    return bundle.sections.map((section) => ({
      id: section.id,
      products: itemsOf(section, order).flatMap(({ product }) =>
        product ? [product.id] : [],
      ),
    }))
  }
  const isWrong = ([, saved]: [string, unknown]) =>
    !isSame(inStore(saved), inPlugin(saved))
  const isApplied = ([, saved]: [string, unknown]) =>
    inPlugin(saved) !== undefined ||
    !isSame(inStore(saved), asCentra(bundle.sections))
  return [
    ...Object.entries(right).filter(isWrong),
    ...Object.entries(wrong).filter(isApplied),
  ].map(([name]) => name)
}

/** Four at a time, so that Centra isn't busy. */
const forEach = async <Item, Result>(
  items: Item[],
  run: (item: Item) => Promise<Result>,
) => {
  const results: Result[] = []
  for (let from = 0; from < items.length; from += 4) {
    results.push(...(await Promise.all(items.slice(from, from + 4).map(run))))
  }
  return results
}

const readBundles = async ({ name, catalogue }: Api): Promise<Bundle[]> => {
  const readPage = (page: number) => catalogue.products({ page, limit: 100 })
  const first = await readPage(1)
  const others = Array.from({ length: first.lastPage - 1 }, (_, at) => at + 2)
  const pages = [first, ...(await forEach(others, readPage))]
  const ids = pages
    .flatMap(({ items }) => items)
    .filter(({ bundleType }) => bundleType === 'flexible')
    .map(({ id }) => id)
  const bundles = await forEach([...new Set(ids)], (id) => catalogue.bundle(id))
  const found = bundles
    .filter((bundle) => bundle !== null)
    .map(({ id, sections }) => ({
      id,
      sections: sections.map((section) => ({
        ...section,
        // The store skips one that the Checkout API doesn't describe.
        products: section.products.filter((product) => product.name),
      })),
    }))
    .sort((a, b) => a.id - b.id)
  if (!found.some(({ sections }) => sections.some((s) => s.products[1]))) {
    throw new CheckError(
      `The ${name} has no flexible bundle with products to order, so nothing was checked`,
    )
  }
  return found
}

/** What is wrong, by the ID of its bundle. */
const checkApi = async (api: Api, bundles: Bundle[]) => {
  const found = await forEach(bundles, async (bundle) => {
    const inStore = await api.read(bundle.id)
    return findDifferences(bundle, bundles, inStore).map((field) => ({
      id: bundle.id,
      problem: `${api.name}: the store and the plugin differ with ${field}`,
    }))
  })
  return found.flat()
}

/** The bundles that one API gives in another way than the other. */
export const compareApis = (some: Bundle[], others: Bundle[]) => {
  const toText = ({ sections }: Bundle) =>
    JSON.stringify(
      sections.map(({ quantity }, at) => [quantity, asCentra(sections)[at]]),
    )
  const one = new Map(some.map((bundle) => [bundle.id, toText(bundle)]))
  const other = new Map(others.map((bundle) => [bundle.id, toText(bundle)]))
  return [...new Set([...one.keys(), ...other.keys()])]
    .filter((id) => one.get(id) !== other.get(id))
    .map((id) => ({ id, problem: 'The two APIs give different bundles' }))
}

const main = async () => {
  const apis = [
    storefront(readConnection(process.env, 'CENTRA')),
    checkout(readConnection(process.env, 'CENTRA_CHECKOUT')),
  ] as const
  const [some, others] = await Promise.all([
    readBundles(apis[0]),
    readBundles(apis[1]),
  ])
  const found = await Promise.all([
    checkApi(apis[0], some),
    checkApi(apis[1], others),
  ])
  const problems = [...found.flat(), ...compareApis(some, others)]
  for (const problem of new Set(problems.map((one) => one.problem))) {
    const ids = problems.filter((one) => one.problem === problem)
    const list = ids.map(({ id }) => id).join(', ')
    console.error(
      process.argv.includes('--ids') ? `${problem}: ${list}` : problem,
    )
  }
  if (problems.length > 0) {
    process.exitCode = 1
    return
  }
  console.log(
    'With the bundles of QA, the store has the order of the plugin in the Storefront API and in the Checkout API',
  )
}

if (import.meta.main) {
  try {
    await main()
  } catch (error) {
    const isSafe =
      error instanceof CheckError || error instanceof CatalogueError
    console.error(isSafe ? error.message : 'It failed for an unknown reason')
    process.exitCode = 1
  }
}
