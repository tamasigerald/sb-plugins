import { useCallback, useEffect, useRef, useState } from 'react'
import type { Bundle } from 'sb-centra-client'
import { readBundle } from './bundles'
import { type AskProxy, type ProxyProblem, problemOf } from './proxy'

/** Long enough to see that something was asked when the answer is immediate. */
const SHORTEST_REFRESH = 400

type Known = {
  bundle?: Bundle
  /** Why the last question failed. What was known before stays. */
  problem?: ProxyProblem
  isAsking: boolean
}
type AllKnown = Readonly<Record<string, Known>>

/**
 * The bundle at this path of the proxy. The ones that were read stay here, so
 * that they are there at once when the editor opens them again.
 */
export function useBundle(ask: AskProxy, path: string | undefined) {
  const [all, setAll] = useState<AllKnown>({})
  /** The number of the latest question of each one: an older answer isn't used. */
  const latest = useRef<Record<string, number>>({})
  const count = useRef(0)
  /** Once the editor wants fresh data, the proxy's memory isn't asked again. */
  const isFresh = useRef(false)

  /** Whether it was read, and no newer question took its place. */
  const read = useCallback(
    async (path: string, isTriedAgain: boolean) => {
      count.current += 1
      const mine = count.current
      latest.current[path] = mine
      const answer = (known: Partial<Known>) => {
        if (latest.current[path] !== mine) return false
        setAll((all) => ({
          ...all,
          [path]: {
            ...all[path],
            ...known,
            isAsking: false,
          },
        }))
        return known.bundle !== undefined
      }
      try {
        const [bundle] = await Promise.all([
          readBundle(ask, path, isFresh.current),
          isTriedAgain &&
            new Promise((resolve) => setTimeout(resolve, SHORTEST_REFRESH)),
        ])
        return answer({ bundle })
      } catch (reason) {
        return answer({ problem: problemOf(reason) })
      }
    },
    [ask],
  )
  useEffect(() => {
    if (path && !latest.current[path]) read(path, false)
  }, [path, read])

  const known = path === undefined ? undefined : all[path]
  const askAgain = async (before: Partial<Known>) => {
    latest.current = {}
    setAll(path === undefined ? {} : { [path]: { ...before, isAsking: true } })
    return path === undefined || read(path, true)
  }
  return {
    bundle: known?.bundle,
    problem: known?.problem,
    isRefreshing: known?.bundle !== undefined && known.isAsking,
    /**
     * What is on the screen stays there meanwhile. The others are forgotten.
     * It says whether nothing failed.
     */
    refresh: () => {
      isFresh.current = true
      return askAgain({ bundle: known?.bundle })
    },
    /** After an error or without products there is nothing to keep. */
    startAgain: () => {
      // A bundle that is empty was read, and an error isn't remembered.
      if (known?.bundle) isFresh.current = true
      askAgain({})
    },
  } as const
}

export type OpenBundle = ReturnType<typeof useBundle>
