import { useCallback, useEffect, useRef, useState } from 'react'
import type { Bundle } from 'sb-centra-client'
import { type AskProxy, type ProxyProblem, problemOf } from 'ui/lib/proxy'
import { readBundle } from './bundles'

/** Long enough to see that something was asked when the answer is immediate. */
const SHORTEST_REFRESH = 400

/** How many bundles are asked for at the same time. */
const MOST_AT_ONCE = 5

type Known = {
  bundle?: Bundle
  /** Why the last question failed. What was known before stays. */
  problem?: ProxyProblem
  isAsking: boolean
  /** The line over the list says it, because the editor asked for it there. */
  isRefreshing?: boolean
}
type AllKnown = Readonly<Record<string, Known>>

type Needed = {
  /** The path of the open bundle, which is asked for before the others. */
  open?: string
  /** The paths of the ones whose changes the list counts. */
  counted: string[]
  /** The list can still change, so its counts wait for it. */
  isListRefreshing: boolean
}

/**
 * The open bundle, and the ones that the list counts, by their path of the
 * proxy. The ones that were read stay here, so that they are there at once when
 * the editor opens them.
 */
export function useBundle(
  ask: AskProxy,
  { open, counted, isListRefreshing }: Needed,
) {
  const [all, setAll] = useState<AllKnown>({})
  /** What the list counts with: the answers of its rows arrive there together. */
  const [inList, setInList] = useState<AllKnown>({})
  const needed = open === undefined ? counted : [open, ...counted]
  const latestNeeded = useRef(needed)
  /** The number of the latest question of each one: an older answer isn't used. */
  const latest = useRef<Record<string, number>>({})
  const count = useRef(0)
  const running = useRef(0)
  /** Once the editor wants fresh data, the proxy's memory isn't asked again. */
  const isFresh = useRef(false)
  const shortest = useRef<Promise<unknown>>(undefined)

  /** Asks for what is needed and wasn't asked for, as far as there is room. */
  const readNext = useCallback(() => {
    const read = async (path: string) => {
      count.current += 1
      const mine = count.current
      latest.current[path] = mine
      running.current += 1
      let answer: Partial<Known>
      try {
        answer = { bundle: await readBundle(ask, path, isFresh.current) }
      } catch (reason) {
        answer = { problem: problemOf(reason) }
      }
      running.current -= 1
      readNext()
      await shortest.current
      if (latest.current[path] !== mine) return
      setAll((all) => ({
        ...all,
        [path]: { bundle: all[path]?.bundle, ...answer, isAsking: false },
      }))
    }
    for (const path of latestNeeded.current) {
      if (running.current >= MOST_AT_ONCE) return
      if (!(path in latest.current)) read(path)
    }
  }, [ask])
  useEffect(() => {
    latestNeeded.current = needed
    readNext()
  })
  useEffect(
    () => () => {
      latestNeeded.current = []
    },
    [],
  )

  /** From the render that needs it, before the question itself. */
  const isOnItsWay = (path: string) => all[path]?.isAsking ?? true
  const isWaiting = isListRefreshing || counted.some(isOnItsWay)
  if (!isWaiting && counted.some((path) => inList[path] !== all[path])) {
    setInList({
      ...inList,
      ...Object.fromEntries(
        counted.flatMap((path) => (all[path] ? [[path, all[path]]] : [])),
      ),
    })
  }

  const known = open === undefined ? undefined : all[open]
  const failed = needed.filter((path) => all[path]?.problem)
  const askAgain = (paths: string[], isRefreshing: boolean) => {
    for (const path of paths) delete latest.current[path]
    shortest.current = new Promise((resolve) =>
      setTimeout(resolve, SHORTEST_REFRESH),
    )
    setAll((all) => ({
      ...all,
      ...Object.fromEntries(
        paths.map((path) => [
          path,
          {
            bundle: isRefreshing ? all[path]?.bundle : undefined,
            isAsking: true,
            isRefreshing,
          },
        ]),
      ),
    }))
  }
  /** Fresh data is wanted, so what isn't on the screen is forgotten. */
  const forgetOthers = () => {
    isFresh.current = true
    const isNeeded = ([path]: [string, unknown]) => needed.includes(path)
    latest.current = Object.fromEntries(
      Object.entries(latest.current).filter(isNeeded),
    )
    setAll((all) => Object.fromEntries(Object.entries(all).filter(isNeeded)))
  }

  return {
    open: {
      bundle: known?.bundle,
      problem: known?.problem,
      /** After an error or without products there is nothing to keep. */
      startAgain: () => {
        if (open === undefined) return
        // A bundle that is empty was read, and an error isn't remembered.
        if (known?.bundle) forgetOthers()
        askAgain([open], false)
      },
    },
    /** The bundle that the list counts with. It can be older than the open one. */
    inList: (path: string) => inList[path]?.bundle,
    /** The list counts with what is known now, because the editor changes it. */
    countNow: (path: string) => {
      const now = all[path]
      if (now) setInList((inList) => ({ ...inList, [path]: now }))
    },
    /** Something that is needed isn't there yet. */
    isAsking: needed.some(isOnItsWay),
    isRefreshing: needed.some((path) => all[path]?.isRefreshing),
    hasFailed: failed.length > 0,
    /** Centra no longer has one that the list still shows. */
    hasGone: failed.some((path) => all[path]?.problem === 'gone'),
    /** For the line over the list. An open bundle without data says its own. */
    problem: failed
      .filter((path) =>
        path === open ? known?.bundle : inList[path]?.problem !== undefined,
      )
      .map((path) => all[path]?.problem)[0],
    /** What is on the screen stays there meanwhile. The others are forgotten. */
    refresh: () => {
      forgetOthers()
      askAgain(needed, true)
    },
    /** Only what failed. */
    tryAgain: () => askAgain(failed, true),
  } as const
}

export type OpenBundle = ReturnType<typeof useBundle>['open']
