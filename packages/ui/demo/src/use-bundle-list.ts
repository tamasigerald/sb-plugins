import { useDeferredValue, useState } from 'react'
import { announce } from '#lib/announce'
import { type Bundle, bundles } from './data'
import { useDemo } from './demo-context'

const PAGE = 25

export const ORDER_FILTERS = {
  all: 'All bundles',
  custom: 'Custom order',
  centra: 'Centra’s order',
} as const
export type OrderFilter = keyof typeof ORDER_FILTERS

export type Row = {
  id: number
  name: string
  /** Missing in Centra when it isn't there. */
  bundle?: Bundle
  hasOrder: boolean
}

/** The search and the filters, which the picker (#13) also uses. */
export function useBundleList() {
  const { orders, states } = useDemo()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [order, setOrder] = useState<OrderFilter>('all')
  const [shown, setShown] = useState(PAGE)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const words = useDeferredValue(query.trim().toLowerCase())

  const missing = Object.keys(orders)
    .map(Number)
    .filter((id) => !bundles.some((bundle) => bundle.id === id))
  const all: Row[] = [
    ...missing.map((id) => ({ id, name: `Bundle ${id}`, hasOrder: true })),
    ...bundles.map((bundle) => ({
      id: bundle.id,
      name: bundle.name,
      bundle,
      hasOrder: bundle.id in orders,
    })),
  ]
  const found = all.filter(
    (row) =>
      row.name.toLowerCase().includes(words) &&
      (category === 'all' || row.bundle?.category === category) &&
      (order === 'all' || row.hasOrder === (order === 'custom')),
  )

  const andStartAgain =
    <Value>(change: (value: Value) => void) =>
    (value: Value) => {
      change(value)
      setShown(PAGE)
    }

  return {
    state: states.list,
    query,
    setQuery: andStartAgain(setQuery),
    category,
    setCategory: andStartAgain(setCategory),
    order,
    setOrder: andStartAgain(setOrder),
    clear: () => {
      setQuery('')
      setCategory('all')
      setOrder('all')
      setShown(PAGE)
    },
    total: found.length,
    rows: found.slice(0, shown),
    next: Math.min(PAGE, found.length - shown),
    showMore: () => setShown((count) => count + PAGE),
    isRefreshing,
    refresh: () => {
      if (isRefreshing) return
      setIsRefreshing(true)
      setTimeout(() => {
        setIsRefreshing(false)
        announce('The list is up to date')
      }, 900)
    },
  }
}

export type BundleList = ReturnType<typeof useBundleList>
