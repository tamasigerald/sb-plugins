// Checks with the real bundles of a Centra QA store, through both of its APIs,
// that the code that stores copy gives the order that the editor sees. It only
// reads, and its output can go in a pull request: it has nothing of the store.
// Usage: bun run check:qa [--ids], which also prints the IDs of what is wrong.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type Catalogue,
  createCheckoutCatalogue,
  createStorefrontCatalogue,
  type Section,
} from 'sb-centra-client'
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
import { itemsOf } from '../src/bundle-items'
import { readSavedOrders, type SectionOrder } from '../src/saved-orders'
import { sectionsOf } from '../store/checkout'
import { orderSections } from '../store/order-sections'

type Bundle = { id: number; sections: Section[] }
type Api = {
  name: string
  catalogue: Catalogue
  /** Asks for a bundle as the README says. Returns what the store shows with a field. */
  read: (id: number) => Promise<(saved: unknown) => SectionOrder[]>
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
    const read = await tryRequest(() => api.read(bundle.id))
    return 'problem' in read
      ? [read.problem]
      : findDifferences(bundle, bundles, read.result).map(
          (field) => `the store and the plugin differ with ${field}`,
        )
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

const check = async () => {
  const settings = readConnections(process.env)
  const apis = [
    storefront(settings.storefront),
    checkout(settings.checkout),
  ] as const
  const [some, others] = await Promise.all([
    readBundles(apis[0]),
    readBundles(apis[1]),
  ])
  const found = await Promise.all([
    checkApi(apis[0], some),
    checkApi(apis[1], others),
  ])
  return [...found.flat(), ...compareApis(some, others)]
}

if (import.meta.main) {
  await runCheck(
    check,
    'With the bundles of QA, the store has the order of the plugin in the Storefront API and in the Checkout API',
  )
}
