import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { type AskProxy, type ProxyProblem, problemOf } from '#lib/proxy'
import { type NamedType, type Result, readNames } from '#lib/results'

type Names = {
  items?: Result[]
  /** Why the last question failed. What was known before stays. */
  problem?: ProxyProblem
  isAsking: boolean
}

const UNASKED: Names = { isAsking: true }

/**
 * All the names of each type that is wanted, once: to pick them, or to filter
 * the products by them.
 */
export const useNames = (ask: AskProxy, wanted: readonly NamedType[]) => {
  const [all, setAll] = useState<{ [type in NamedType]?: Names }>({})
  /** The number of the latest question of each type: an older answer isn't used. */
  const latest = useRef<{ [type in NamedType]?: number }>({})

  /** Gives why it failed, if it did. */
  const read = async (type: NamedType, isFresh: boolean, shortest = 0) => {
    const mine = (latest.current[type] ?? 0) + 1
    latest.current[type] = mine
    const answer = (names: Partial<Names>) => {
      if (latest.current[type] !== mine) return
      setAll((before) => ({
        ...before,
        [type]: { ...before[type], isAsking: false, ...names },
      }))
    }
    answer({ isAsking: true })
    try {
      const [items] = await Promise.all([
        readNames(ask, type, isFresh),
        new Promise((resolve) => setTimeout(resolve, shortest)),
      ])
      answer({ items, problem: undefined })
      return undefined
    } catch (reason) {
      const problem = problemOf(reason)
      answer({ problem })
      return problem
    }
  }
  const readNew = useEffectEvent(() => {
    for (const type of wanted) if (!latest.current[type]) read(type, false)
  })
  const question = wanted.join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is asked when the types change
  useEffect(() => readNew(), [question])

  return { of: (type: NamedType) => all[type] ?? UNASKED, read }
}
