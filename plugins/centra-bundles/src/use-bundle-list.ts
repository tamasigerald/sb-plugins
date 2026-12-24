import {
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from 'react'
import { type ListedBundle, readBundles } from './bundles'
import { type AskProxy, type ProxyProblem, problemOf } from './proxy'
import type { BundleOrder } from './saved-orders'

/** How many rows are shown at first, and how many more each time. */
const PAGE = 25

/** Long enough to see that something was asked when the answer is immediate. */
const SHORTEST_REFRESH = 400

export const ORDER_FILTERS = {
  all: 'All bundles',
  custom: 'Custom order',
  centra: 'Centra’s order',
} as const
export type OrderFilter = keyof typeof ORDER_FILTERS

export const ALL_CATEGORIES = 'All categories'

export type Row = {
  id: number
  name: string
  /** Missing in Centra when it isn't there. */
  bundle?: ListedBundle
  hasOrder: boolean
}

const categoryOf = ({ category }: ListedBundle) =>
  category ? category.name.join(' / ') || category.uri : undefined

/** What the proxy has, and asking it again. */
const useBundles = (ask: AskProxy, savedIds: number[]) => {
  const [bundles, setBundles] = useState<ListedBundle[]>()
  const [problem, setProblem] = useState<ProxyProblem>()
  const [isAsking, setIsAsking] = useState(true)
  const latestIds = useRef(savedIds)
  useEffect(() => {
    latestIds.current = savedIds
  })

  /** The number of the latest question, because an older answer isn't used. */
  const latest = useRef(0)
  /** Whether it brought what Centra has now. */
  const read = useCallback(
    async (isFresh: boolean) => {
      latest.current += 1
      const mine = latest.current
      let isUpToDate = false
      try {
        const [found] = await Promise.all([
          readBundles(ask, { savedIds: latestIds.current, isFresh }),
          isFresh &&
            new Promise((resolve) => setTimeout(resolve, SHORTEST_REFRESH)),
        ])
        if (latest.current !== mine) return false
        setBundles(found)
        setProblem(undefined)
        isUpToDate = isFresh
      } catch (reason) {
        if (latest.current !== mine) return false
        setProblem(problemOf(reason))
      }
      setIsAsking(false)
      return isUpToDate
    },
    [ask],
  )
  useEffect(() => {
    read(false)
    return () => {
      latest.current += 1
    }
  }, [read])

  return {
    bundles,
    problem,
    isAsking,
    /** What is on the screen stays there meanwhile. */
    refresh: async () => {
      if (isAsking) return false
      setIsAsking(true)
      return read(bundles !== undefined)
    },
  }
}

/** The bundles of Centra and the missing ones, with the search and the filters. */
export function useBundleList(ask: AskProxy, orders: BundleOrder[]) {
  const savedIds = orders.map(({ id }) => id)
  const { bundles, problem, isAsking, refresh } = useBundles(ask, savedIds)
  const [query, setQuery] = useState('')
  const [chosenCategory, setCategory] = useState(ALL_CATEGORIES)
  const [order, setOrder] = useState<OrderFilter>('all')
  const [shown, setShown] = useState(PAGE)
  const words = useDeferredValue(query.trim().toLowerCase())

  const known = new Set(bundles?.map(({ id }) => id))
  const ordered = new Set(savedIds)
  const missing = bundles ? savedIds.filter((id) => !known.has(id)) : []
  const rows: Row[] = [
    ...missing.map((id) => ({ id, name: `Bundle ${id}`, hasOrder: true })),
    ...(bundles ?? []).map((bundle) => ({
      id: bundle.id,
      name: bundle.name,
      bundle,
      hasOrder: ordered.has(bundle.id),
    })),
  ]
  const categories = [
    ...new Set((bundles ?? []).flatMap((one) => categoryOf(one) ?? [])),
  ].sort((one, other) => one.localeCompare(other))
  // Fresh data may not have the one that was chosen.
  const category = categories.includes(chosenCategory)
    ? chosenCategory
    : ALL_CATEGORIES
  const found = rows.filter(
    ({ name, bundle, hasOrder }) =>
      name.toLowerCase().includes(words) &&
      (category === ALL_CATEGORIES ||
        (bundle && categoryOf(bundle) === category)) &&
      (order === 'all' || hasOrder === (order === 'custom')),
  )

  const andStartAgain =
    <Value>(change: (value: Value) => void) =>
    (value: Value) => {
      change(value)
      setShown(PAGE)
    }

  return {
    /** Whether there is a list, even an old one. */
    state: bundles ? 'ready' : isAsking ? 'loading' : 'error',
    /** Why the last question failed. */
    problem: isAsking ? undefined : problem,
    isRefreshing: isAsking && bundles !== undefined,
    refresh,

    query,
    setQuery: andStartAgain(setQuery),
    categories,
    category,
    setCategory: andStartAgain(setCategory),
    order,
    setOrder: andStartAgain(setOrder),
    clear: () => {
      setQuery('')
      setCategory(ALL_CATEGORIES)
      setOrder('all')
    },

    /** Every one, whatever is searched. */
    all: rows,
    total: found.length,
    rows: found.slice(0, shown),
    next: Math.min(PAGE, found.length - shown),
    showMore: () => setShown((count) => count + PAGE),
  } as const
}

/** As the pane has it, where nobody waits for the answer. */
export type BundleList = Omit<ReturnType<typeof useBundleList>, 'refresh'> & {
  refresh: () => void
}
