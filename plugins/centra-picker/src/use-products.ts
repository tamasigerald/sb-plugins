import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Details, Supports } from 'ui/lib/catalogue'
import { type AskProxy, type ProxyProblem, problemOf } from 'ui/lib/proxy'
import {
  PAGE,
  type ProductSearch,
  type Products,
  readProducts,
  withMore,
} from './results'

const keyOf = (search: ProductSearch) => JSON.stringify(search)
const EVERYTHING = keyOf({ search: '', filters: {} })

/** A new search, the next page of it, or all its pages with fresh data. */
type Kind = 'new' | 'more' | 'fresh'

type Props = {
  ask: AskProxy
  /** Nothing is asked without it. */
  search?: ProductSearch
  details: Details
  supports: Supports
}

/** The products of a search, which Centra does. */
export const useProducts = ({ ask, search, details, supports }: Props) => {
  const key = search && keyOf(search)
  const [found, setFound] = useState<Products & { key: string }>()
  const [failed, setFailed] = useState<{
    key: string
    problem: ProxyProblem
    isMore: boolean
  }>()
  const [asking, setAsking] = useState<Kind>()
  /** The number of the latest question, because an older answer isn't used. */
  const latest = useRef(0)
  /** Once the editor wants fresh data, the proxy's memory isn't asked again. */
  const isFresh = useRef(false)

  const isCurrent = found !== undefined && found.key === key
  const isNew =
    key !== undefined && !isCurrent && (asking === 'new' || failed?.key !== key)

  /** Gives why it failed, if it did. */
  const read = async (kind: Kind, shortest = 0) => {
    if (!search || !key) return undefined
    latest.current += 1
    const mine = latest.current
    const before = kind !== 'new' && isCurrent ? found : undefined
    if (before && kind === 'fresh') isFresh.current = true
    const pages = before?.pages ?? 0
    setAsking(kind)
    let problem: ProxyProblem | undefined
    try {
      const [products] = await Promise.all([
        readProducts(
          ask,
          {
            ...search,
            first: kind === 'more' ? pages + 1 : 1,
            last: kind === 'more' ? pages + 1 : Math.max(1, pages),
            isFresh: isFresh.current,
          },
          details,
          supports,
        ),
        new Promise((resolve) => setTimeout(resolve, shortest)),
      ])
      if (latest.current !== mine) return undefined
      const all =
        before && kind === 'more' ? withMore(before, products) : products
      setFound({ ...all, key })
      setFailed(undefined)
    } catch (reason) {
      if (latest.current !== mine) return undefined
      problem = problemOf(reason)
      setFailed({ key, problem, isMore: kind === 'more' })
    }
    setAsking(undefined)
    return problem
  }

  const change = useEffectEvent(() => {
    if (key && !isCurrent) {
      read('new')
      return
    }
    // What is on its way is of another search, also when this one is known.
    latest.current += 1
    setAsking(undefined)
    if (!key) setFound((now) => (now?.key === EVERYTHING ? now : undefined))
  })
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is asked when the search changes
  useEffect(() => change(), [key])

  const problem = failed && failed.key === key ? failed : undefined
  return {
    /** The ones of the search before stay until the new ones are there. */
    items: isCurrent || isNew ? found?.items : undefined,
    total: found?.total ?? 0,
    next: found ? Math.min(PAGE, found.total - found.pages * PAGE) : 0,
    isNew,
    isGettingMore: asking === 'more',
    isAsking: asking !== undefined,
    problem: asking ? undefined : problem?.problem,
    /** What failed is the next page. */
    isMoreFailed: problem?.isMore === true,
    read,
  }
}
