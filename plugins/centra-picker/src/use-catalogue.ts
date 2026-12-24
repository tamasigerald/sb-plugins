import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { announce } from 'ui/lib/announce'
import { leave, leftByPrevious } from 'ui/lib/previous-page'
import { type AskProxy, connect, type ProxyProblem } from 'ui/lib/proxy'
import {
  type Items,
  keyOf,
  offeredOf,
  readCatalogue,
  readLeftItems,
  type Supports,
} from './catalogue'
import { demoProxy } from './demo/proxy'
import type { Options } from './options'
import { isProblem, textOf } from './proxy'
import type { Selection } from './saved-selection'
import type { ItemType } from './types'

/** Long enough to see that something was tried when the answer is immediate. */
const SHORTEST_TRY = 400

const PREVIOUS = 'catalogue'

/** What the proxy told, and which address and details it is of. */
type Known = {
  source: string
  items: Items
  /** Nothing, while nobody knows what the connection can't do. */
  supports?: Supports
  /** Why the last question failed. What was known before stays. */
  problem?: ProxyProblem
  /** Whether any question was answered, also with a problem. */
  isAnswered: boolean
}

const nothingOf = (source: string): Known => ({
  source,
  items: {},
  isAnswered: false,
})

/** What the page before was told, so that nothing is asked or loaded again. */
const knownByPrevious = (source: string): Known => {
  const left = Object(leftByPrevious(PREVIOUS))
  const items = readLeftItems(left.items)
  const hasProblem = isProblem(left.problem)
  const isRight = left.source === source && (hasProblem || !left.problem)
  if (!isRight || !items) return nothingOf(source)
  return {
    source,
    items,
    supports: Object(left.supports),
    problem: hasProblem ? left.problem : undefined,
    isAnswered: true,
  }
}

/** What the field says, if anything keeps the editor from picking. */
const explain = (
  { problem, supports }: Pick<Known, 'problem' | 'supports'>,
  types: ItemType[],
  type: ItemType,
) => {
  if (offeredOf(types, supports).length === 0)
    return textOf('unsupported', types)
  return problem && textOf(problem, [type])
}

/**
 * What the connection knows of the selection. It is asked when the field opens,
 * and when the story has an item that nobody has asked for. Without an address
 * nothing is asked: the options say why.
 */
export const useCatalogue = (
  { proxyUrl, environment, types, show, priceList }: Options,
  { type = types[0] ?? 'product', items }: Selection,
  token: string | undefined,
) => {
  const latestToken = useRef(token)
  useEffect(() => {
    latestToken.current = token
  }, [token])

  const proxy = useMemo(
    () =>
      proxyUrl === undefined
        ? undefined
        : connect(
            { proxyUrl, environment },
            () => latestToken.current,
            demoProxy,
          ),
    [proxyUrl, environment],
  )
  const source = JSON.stringify([proxyUrl, environment, show, priceList])
  const latestSource = useRef(source)
  useLayoutEffect(() => {
    latestSource.current = source
  }, [source])

  const [stored, setStored] = useState(() => knownByPrevious(source))
  // Until the new address answers, nothing of the old one is shown.
  const known = stored.source === source ? stored : nothingOf(source)
  useEffect(
    () => leave(PREVIOUS, stored.isAnswered ? stored : undefined),
    [stored],
  )

  const unknown = items
    .map(({ id }) => id)
    .filter((id) => !(keyOf(type, id) in known.items))

  /** The latest question: only its problem counts. */
  const latest = useRef(0)
  /** Gives what it says of a problem, unless the answer is of an old address. */
  const ask = async (proxy: AskProxy, shortest = 0) => {
    latest.current += 1
    const mine = latest.current
    const [answer] = await Promise.all([
      readCatalogue(proxy, { type, ids: unknown, show, priceList }),
      new Promise((resolve) => setTimeout(resolve, shortest)),
    ])
    if (latestSource.current !== source) return undefined
    setStored((before) => {
      const base = before.source === source ? before : nothingOf(source)
      return {
        source,
        items: { ...base.items, ...answer.items },
        supports: answer.supports ?? base.supports,
        problem: mine === latest.current ? answer.problem : base.problem,
        isAnswered: true,
      }
    })
    return { text: explain(answer, types, type) }
  }

  /**
   * What was asked for already. An item that is removed, or one that failed, asks
   * nothing again by itself.
   */
  const asked = useRef({
    source: known.isAnswered ? source : undefined,
    keys: new Set(Object.keys(known.items)),
  })
  const askNew = useEffectEvent(async () => {
    if (!proxy) return
    const isNewSource = asked.current.source !== source
    if (isNewSource) asked.current = { source, keys: new Set() }
    const { keys } = asked.current
    const wanted = unknown.map((id) => keyOf(type, id))
    if (!isNewSource && wanted.every((key) => keys.has(key))) return
    for (const key of wanted) keys.add(key)
    const told = await ask(proxy)
    if (told?.text) announce(told.text)
  })
  const question = `${source} ${type} ${unknown}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is asked when the question changes
  useEffect(() => {
    askNew()
  }, [question])

  const [tried, setTried] = useState<string>()
  const isTrying = tried === source
  const retry = async () => {
    if (!proxy || isTrying) return
    setTried(source)
    announce('Trying…')
    const told = await ask(proxy, SHORTEST_TRY)
    if (!told) return
    setTried(undefined)
    announce(told.text ?? 'It works again')
  }

  const problem = explain(known, types, type)
  const offered = offeredOf(types, known.supports)
  return {
    /** What is known of an item: `null` is a missing one. */
    find: (id: number) => known.items[keyOf(type, id)],
    /** Whether what isn't known yet is on its way. */
    isLoading: proxy !== undefined && known.problem === undefined,
    /** What can be picked. When the connection has none of it, `problem` says so. */
    offered: offered.length > 0 ? offered : types,
    problem,
    isTrying,
    retry,
  }
}

export type Catalogue = ReturnType<typeof useCatalogue>
