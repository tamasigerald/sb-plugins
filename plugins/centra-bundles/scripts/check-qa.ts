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
import { createRequest as createCheckoutRequest } from '../../../packages/sb-centra-client/src/checkout/request.ts'
import { TypedDocumentString } from '../../../packages/sb-centra-client/src/storefront/generated/graphql.ts'
import { createRequest as createStorefrontRequest } from '../../../packages/sb-centra-client/src/storefront/request.ts'
import { itemsOf } from '../src/bundle-items'
import { readSavedOrders, type SectionOrder } from '../src/saved-orders'
import { sectionsOf } from '../store/checkout'
import { orderSections } from '../store/order-sections'

type Bundle = { id: number; sections: Section[] }
/** What is wrong with a bundle. The text has nothing of the store, so the ID is apart. */
type Problem = { id: number; problem: string }
type Api = {
  name: string
  catalogue: Catalogue
  /** Asks for a bundle as the README says. Returns what the store shows with a field. */
  read: (id: number) => Promise<(saved: unknown) => SectionOrder[]>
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
  // Production is at centra.com, whatever the name of the store.
  const { hostname } = url
  if (!/qa[.-]/.test(hostname) || /(^|\.)centra\.com$/.test(hostname)) {
    throw new CheckError(
      `${prefix}_ENDPOINT isn't an address of QA, such as one at centraqa.com`,
    )
  }
  return { endpoint, token }
}

const README = join(import.meta.dirname, '../README.md')
const readQuery = () => {
  const query = /```graphql\n(.+?)```/s.exec(readFileSync(README, 'utf8'))?.[1]
  if (!query) throw new CheckError('The README has no query')
  return query
}

export const storefront = (connection: Connection): Api => {
  const request = createStorefrontRequest(connection)
  const query = new TypedDocumentString<
    {
      displayItem: {
        id: number
        bundle: { sections: { id: number; items: { id: number }[] }[] } | null
      } | null
    },
    { id: number }
  >(readQuery())
  return {
    name: 'Storefront API',
    catalogue: createStorefrontCatalogue(connection),
    read: async (id) => {
      const { displayItem: item } = await request(query, { id })
      const sections = item?.bundle?.sections
      if (!sections)
        throw new CheckError('the request of the README has no bundle')
      return (saved) =>
        orderSections(saved, item.id, sections).map((one) => ({
          id: one.id,
          products: one.items.map((product) => product.id),
        }))
    },
  }
}

export const checkout = (connection: Connection): Api => {
  const request = createCheckoutRequest(connection)
  return {
    name: 'Checkout API',
    catalogue: createCheckoutCatalogue(connection),
    read: async (id) => {
      // The plugin reads every market too. A store sends the shopper's.
      const answer = await request(`bundles/${id}`, {
        includeSectionProducts: true,
        market: 'all',
        pricelist: 'all',
      })
      return (saved) =>
        sectionsOf(saved, answer as Parameters<typeof sectionsOf>[1]).map(
          ({ section, products }) => ({
            id: Number(section),
            products: products.map(({ product }) => Number(product)),
          }),
        )
    },
  }
}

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

const asCentra = (sections: Section[]): SectionOrder[] =>
  sections.map(({ id, products }) => ({
    id,
    products: products.map((product) => product.id),
  }))

/** The fields with which the store doesn't show what the editor sees. */
export const findDifferences = (
  bundle: Bundle,
  bundles: Bundle[],
  inStore: (saved: unknown) => SectionOrder[],
): string[] => {
  const { right, wrong } = fieldsOf(bundles)
  const inPlugin = (saved: unknown): SectionOrder[] | undefined => {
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

/** A request that fails is a problem of its bundle, and the others are still checked. */
export const checkApi = async (
  api: Pick<Api, 'name' | 'read'>,
  bundles: Bundle[],
): Promise<Problem[]> => {
  const problemsOf = async (bundle: Bundle) => {
    try {
      const inStore = await api.read(bundle.id)
      return findDifferences(bundle, bundles, inStore).map(
        (field) => `the store and the plugin differ with ${field}`,
      )
    } catch (error) {
      if (error instanceof CheckError) return [error.message]
      // Its message has the trace of the request, which is another one each time.
      const code = error instanceof CatalogueError ? error.code : 'unknown'
      return [`the request of the README failed (${code})`]
    }
  }
  const found = await forEach(bundles, async (bundle) =>
    (await problemsOf(bundle)).map((problem) => ({
      id: bundle.id,
      problem: `${api.name}: ${problem}`,
    })),
  )
  return found.flat()
}

/** The bundles that one API gives in another way than the other. */
export const compareApis = (some: Bundle[], others: Bundle[]): Problem[] => {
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

/** A line for each problem. The IDs are the store's, so they are only there when asked for. */
export const toLines = (problems: Problem[], withIds: boolean) =>
  [...new Set(problems.map(({ problem }) => problem))].map((problem) => {
    if (!withIds) return problem
    const same = problems.filter((one) => one.problem === problem)
    return `${problem}: ${same.map(({ id }) => id).join(', ')}`
  })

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
  for (const line of toLines(problems, process.argv.includes('--ids'))) {
    console.error(line)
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
