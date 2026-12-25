import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PickerList } from '#components/picker'
import { useNames } from '#hooks/use-names'
import { useProducts } from '#hooks/use-products'
import { announce } from '#lib/announce'
import { type Details, offeredOf, type Supports } from '#lib/catalogue'
import { FACTS, type ItemType } from '#lib/item-types'
import type { AskProxy, ProxyProblem } from '#lib/proxy'
import {
  FILTERS,
  type Filters,
  type FilterType,
  type NamedType,
  PAGE,
} from '#lib/results'

/** Long enough to see that something was asked when the answer is immediate. */
const SHORTEST_REFRESH = 400
/** Centra isn't asked for each letter. */
const TYPING = 250

const ALL = 'all'

type Props = {
  ask: AskProxy
  type: ItemType
  /** What the connection can't do is known, as far as it can be. */
  isReady: boolean
  supports: Supports
  details: Details
  /** Of what is picked. Nothing, when nothing is. */
  pickedType?: ItemType
  /** Reads what is picked again, and gives why it failed. */
  refreshPicked: () => Promise<ProxyProblem | undefined>
}

type View = {
  type: ItemType
  query: string
  filters: Filters
  /** Of the names, which are all here. */
  shown: number
}
const viewOf = (type: ItemType): View => ({
  type,
  query: '',
  filters: {},
  shown: PAGE,
})

/** The text once the editor stops typing. Without a text there is no wait. */
const useSettled = (text: string) => {
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), text ? TYPING : 0)
    return () => clearTimeout(timer)
  }, [text])
  return text && settled
}

/**
 * What can be picked of a type, with its search, its filters and its pages.
 * Centra searches the products. The proxy has no search for the other types, so
 * all their names are read and searched here.
 */
export const useResults = ({
  ask,
  type,
  isReady,
  supports,
  details,
  pickedType,
  refreshPicked,
}: Props) => {
  const [stored, setView] = useState(() => viewOf(type))
  // Another type has its own search, from the first render.
  const view = stored.type === type ? stored : viewOf(type)
  if (view !== stored) setView(view)
  const change = (changes: Partial<View>) =>
    setView({ ...view, shown: PAGE, ...changes })

  const isProduct = type === 'product'
  const offered = isProduct ? offeredOf(FILTERS, supports) : []
  const wanted: readonly NamedType[] = isProduct ? offered : [type]
  const names = useNames(ask, isReady ? wanted : [])

  const search = view.query.trim()
  const settled = useSettled(search)
  /** Fresh data may not have the one that was chosen. */
  const chosenOf = (filter: FilterType) => {
    const id = view.filters[filter]
    return names.of(filter).items?.find((one) => one.id === id)?.id
  }
  const filters = Object.fromEntries(
    offered.flatMap((filter) => {
      const id = chosenOf(filter)
      return id ? [[filter, id]] : []
    }),
  )
  const products = useProducts({
    ask,
    search: isProduct && isReady ? { search: settled, filters } : undefined,
    details,
    supports,
  })

  /** Not while it is asked again. */
  const nameProblem = (type: NamedType) => {
    const { isAsking, problem } = names.of(type)
    return isAsking ? undefined : problem
  }
  const named = isProduct ? undefined : names.of(type)
  const words = search.toLowerCase()
  const matching = named?.items?.filter(({ name }) =>
    name.toLowerCase().includes(words),
  )
  const isSearching = isProduct
    ? products.isNew || settled !== search || !isReady
    : named?.items === undefined && named?.isAsking === true
  const found = isProduct ? products.items : matching?.slice(0, view.shown)
  const problem = isProduct ? products.problem : nameProblem(type)

  const [isRefreshing, setIsRefreshing] = useState(false)
  /** The refresh that is on its way, unless other results took its place. */
  const latest = useRef<object>(undefined)
  /** The names are searched here, so a search of them asks for nothing. */
  const question = JSON.stringify([type, isProduct && settled, filters])
  // biome-ignore lint/correctness/useExhaustiveDependencies: another question ends it
  useLayoutEffect(() => {
    latest.current = undefined
    setIsRefreshing(false)
  }, [question])

  const [pickedProblem, setPickedProblem] = useState<ProxyProblem>()
  /** The same for what is picked, which stays when the results are others. */
  const latestPicked = useRef<object>(undefined)
  // biome-ignore lint/correctness/useExhaustiveDependencies: what it was about has gone
  useLayoutEffect(() => {
    latestPicked.current = undefined
    setPickedProblem(undefined)
  }, [pickedType])

  // What didn't match the search before says nothing of this one.
  const hasOld = found !== undefined && found.length > 0
  const state =
    isSearching && !hasOld ? 'loading' : found === undefined ? 'error' : 'ready'

  const refresh = async () => {
    if (isRefreshing || isSearching || products.isGettingMore) return
    const isFresh = state === 'ready'
    const mine = {}
    latest.current = mine
    latestPicked.current = mine
    setPickedProblem(undefined)
    setIsRefreshing(isFresh)
    const problems = await Promise.all([
      isProduct
        ? products.read(isFresh ? 'fresh' : 'new', SHORTEST_REFRESH)
        : undefined,
      ...wanted.map((one) =>
        names.read(one, names.of(one).items !== undefined, SHORTEST_REFRESH),
      ),
      refreshPicked().then((problem) => {
        if (latestPicked.current === mine) setPickedProblem(problem)
        return problem
      }),
    ])
    if (latest.current !== mine) return
    setIsRefreshing(false)
    // What failed is said by its own line or alert.
    if (isFresh && problems.every((one) => one === undefined))
      announce('The list is up to date')
  }

  /** A filter that this store doesn't have is off, and is no problem. */
  const filterProblem = offered
    .map(nameProblem)
    .find((one) => one && one !== 'unsupported')

  return {
    state,
    isSearching,
    isRefreshing,
    // The next page can be asked for during a refresh, and fail on its own.
    problem: isRefreshing
      ? products.isMoreFailed
        ? products.problem
        : undefined
      : (problem ??
        (isSearching ? undefined : (filterProblem ?? pickedProblem))),
    refresh,
    retry: () => {
      if (products.isMoreFailed) products.read('more')
      else refresh()
    },

    query: view.query,
    setQuery: (query) => change({ query }),
    filters: offered.map((filter) => {
      const { items } = names.of(filter)
      const { one, many } = FACTS[filter]
      return {
        name: filter,
        label: one.charAt(0).toUpperCase() + one.slice(1),
        items: [
          { value: ALL, label: `All ${many}` },
          ...(items ?? []).map(({ id, name }) => ({
            value: String(id),
            label: name,
          })),
        ],
        value: String(chosenOf(filter) ?? ALL),
        onValueChange: (value: string) =>
          change({
            filters: {
              ...view.filters,
              [filter]: value === ALL ? undefined : Number(value),
            },
          }),
        disabled:
          items?.length === 0 || names.of(filter).problem === 'unsupported',
      }
    }),
    isFiltered: search !== '' || Object.keys(filters).length > 0,
    clear: () => change({ query: '', filters: {} }),

    items: found ?? [],
    total: isProduct ? products.total : (matching?.length ?? 0),
    next: isProduct
      ? products.next
      : Math.min(PAGE, (matching?.length ?? 0) - view.shown),
    isGettingMore: products.isGettingMore,
    showMore: () => {
      if (!isProduct) change({ shown: view.shown + PAGE })
      else if (!products.isAsking) products.read('more')
    },
  } satisfies PickerList
}
