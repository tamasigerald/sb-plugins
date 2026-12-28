import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { announce } from '#lib/announce'
import {
  type Items,
  keyOf,
  offeredOf,
  readCatalogue,
  readLeftItems,
  type Shown,
  type Supports,
} from '#lib/catalogue'
import type { CentraOptions } from '#lib/centra-options'
import { type ItemType, nothingText, otherTypeText } from '#lib/item-types'
import { leave, leftByPrevious } from '#lib/previous-page'
import {
  type AskProxy,
  type CommonProblem,
  connect,
  isCommonProblem,
  PROXY_PROBLEMS,
} from '#lib/proxy'
import type { Selection } from '#lib/saved-items'

/** Long enough to see that something was tried when the answer is immediate. */
const SHORTEST_TRY = 400

const PREVIOUS = 'catalogue'

/** What the proxy told, and which address and details it is of. */
type Known = {
  source: string
  items: Items
  /** Empty, while nobody knows what the connection can't do. */
  supports: Supports
  /** Why the last question failed. What was known before stays. */
  problem?: CommonProblem
  /** Whether any question was answered, also with a problem. */
  isAnswered: boolean
}

const nothingOf = (source: string): Known => ({
  source,
  items: {},
  supports: {},
  isAnswered: false,
})

/** What the page before was told, so that nothing is asked or loaded again. */
const knownByPrevious = (source: string): Known => {
  const left = Object(leftByPrevious(PREVIOUS))
  const items = readLeftItems(left.items)
  const hasProblem = isCommonProblem(left.problem)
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

/** What can be picked, and what the field says about it. */
const explain = (
  { problem, supports }: Pick<Known, 'problem' | 'supports'>,
  types: ItemType[],
  { type, items }: Required<Selection>,
) => {
  const offered = offeredOf(types, supports)
  const hasItems = items.length > 0
  const canBeRead = offeredOf(hasItems ? [type] : types, supports).length > 0
  if (offered.length === 0)
    return { offered: types, canBeRead, problem: nothingText(types) }
  if (problem) return { offered, canBeRead, problem: PROXY_PROBLEMS[problem] }
  return {
    offered,
    canBeRead,
    typeProblem: canBeRead ? undefined : otherTypeText(type),
  }
}

type Options = Pick<
  CentraOptions,
  'proxyUrl' | 'environment' | 'show' | 'priceList'
> & {
  /** What an editor can pick. */
  types: ItemType[]
}

/**
 * What the connection knows of the selection. It is asked when the field opens,
 * and when the story has an unknown item that the latest question didn't ask for.
 * Without an address nothing is asked: the options say why.
 */
export const useCatalogue = (
  { proxyUrl, environment, types, show, priceList }: Options,
  { type = types[0] ?? 'product', items }: Selection,
  token: string | undefined,
  /** The invented proxy of the demo mode. */
  demo: AskProxy,
) => {
  const latestToken = useRef(token)
  useEffect(() => {
    latestToken.current = token
  }, [token])

  const proxy = useMemo(
    () =>
      proxyUrl === undefined
        ? undefined
        : connect({ proxyUrl, environment }, () => latestToken.current, demo),
    [proxyUrl, environment, demo],
  )
  const source = JSON.stringify([proxyUrl, environment, show, priceList])
  /** What the field has by the time that an answer comes. */
  const now = useRef({ source, type, items })
  useLayoutEffect(() => {
    now.current = { source, type, items }
  }, [source, type, items])

  const [stored, setStored] = useState(() => knownByPrevious(source))
  /** The same, for an answer that comes before the page is drawn again. */
  const latestStored = useRef(stored)
  // Until the new address answers, nothing of the old one is shown.
  const known = stored.source === source ? stored : nothingOf(source)
  useEffect(
    () => leave(PREVIOUS, stored.isAnswered ? stored : undefined),
    [stored],
  )

  const unknown = items
    .map(({ id }) => id)
    .filter((id) => !(keyOf(type, id) in known.items))

  /**
   * The latest question: only its problem counts. An item that is removed, or one
   * that failed, asks nothing again by itself.
   */
  const latest = useRef({
    source: known.isAnswered ? source : undefined,
    keys: new Set<string>(),
    isAnswered: false,
  })
  /** Gives what it says of a problem, unless the answer is of an old address. */
  const ask = async (proxy: AskProxy, shortest = 0) => {
    const keys = new Set(unknown.map((id) => keyOf(type, id)))
    const mine = { source, keys, isAnswered: false }
    latest.current = mine
    const [answer] = await Promise.all([
      readCatalogue(proxy, { type, ids: unknown, show, priceList }),
      new Promise((resolve) => setTimeout(resolve, shortest)),
    ])
    if (now.current.source !== source) return undefined
    const before = latestStored.current
    const base = before.source === source ? before : nothingOf(source)
    mine.isAnswered = true
    const isLatest = mine === latest.current
    // After the answer of the latest question, an older one only adds to it.
    const isLate = !isLatest && latest.current.isAnswered
    const [older, newer] = isLate ? [answer, base] : [base, answer]
    const supports = { ...older.supports, ...newer.supports }
    latestStored.current = {
      source,
      items: { ...older.items, ...newer.items },
      supports,
      problem: (isLatest ? answer : base).problem,
      isAnswered: true,
    }
    setStored(latestStored.current)
    const { problem } = newer
    const said = explain({ problem, supports }, types, now.current)
    return { text: said.problem ?? said.typeProblem, isLatest }
  }

  const askNew = useEffectEvent(async () => {
    if (!proxy) return
    const { keys, ...asked } = latest.current
    const isAsked = unknown.every((id) => keys.has(keyOf(type, id)))
    if (asked.source === source && isAsked) return
    const told = await ask(proxy)
    // A later question says its own.
    if (told?.isLatest && told.text) announce(told.text)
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
    // Also for options that aren't the ones of now, which can come back.
    setTried((now) => (now === source ? undefined : now))
    if (!told) return
    announce(told.text ?? 'It works again')
  }

  /** Adds to what is known, unless it is of an old address. */
  const add = (items: Items) => {
    if (now.current.source !== source) return
    const before = latestStored.current
    const base = before.source === source ? before : nothingOf(source)
    latestStored.current = { ...base, items: { ...base.items, ...items } }
    setStored(latestStored.current)
  }
  const readFresh = (proxy: AskProxy) =>
    readCatalogue(proxy, {
      type,
      ids: items.map(({ id }) => id),
      show,
      priceList,
      isFresh: true,
    })
  /** Asks Centra again for all that is picked. What failed changes nothing. */
  const refresh = async () => {
    // Without a problem or an item, there is nothing to ask for.
    if (!proxy || (items.length === 0 && !known.problem)) return undefined
    const answer = await readFresh(proxy)
    if (answer.problem || now.current.source !== source) return answer.problem
    add(answer.items)
    latestStored.current = { ...latestStored.current, problem: undefined }
    setStored(latestStored.current)
    return undefined
  }

  const [renewed, setRenewed] = useState<string>()
  const isRenewing = renewed === source
  /**
   * The same for an editor who waits for it in the field, which says why it
   * failed. Gives only what it read, unless it failed or the address changed.
   */
  const renew = async () => {
    if (!proxy) return undefined
    setRenewed(source)
    const [answer] = await Promise.all([
      readFresh(proxy),
      new Promise((resolve) => setTimeout(resolve, SHORTEST_TRY)),
    ])
    setRenewed((now) => (now === source ? undefined : now))
    const before = latestStored.current
    // The address can also have changed and come back, without an answer yet.
    if (now.current.source !== source || before.source !== source)
      return undefined
    const supports = { ...before.supports, ...answer.supports }
    // Another question can have failed meanwhile, and this one doesn't correct it.
    const problem = answer.problem ?? before.problem
    latestStored.current = {
      ...before,
      items: { ...before.items, ...answer.items },
      supports,
      problem,
    }
    setStored(latestStored.current)
    const said = explain(latestStored.current, types, now.current)
    const text = said.problem ?? said.typeProblem
    if (text === undefined) return answer.items
    announce(text)
    return undefined
  }

  const { offered, canBeRead, problem, typeProblem } = explain(known, types, {
    type,
    items,
  })
  return {
    /** The proxy itself, for what else is asked to it. */
    ask: proxy,
    /** The address and the details that everything here is of. */
    source,
    /** What is known of an item: `null` is a missing one. */
    find: (id: number) => known.items[keyOf(type, id)],
    /** The same of any type, also right after `learn`. */
    findNow: (type: ItemType, id: number) =>
      latestStored.current.source === source
        ? latestStored.current.items[keyOf(type, id)]
        : undefined,
    /** Keeps what was read of an item that is picked, so it isn't asked again. */
    learn: (type: ItemType, id: number, item: Shown) =>
      add({ [keyOf(type, id)]: item }),
    refresh,
    renew,
    isRenewing,
    /** What the connection can't do is only known after an answer. */
    isAnswered: known.isAnswered,
    supports: known.supports,
    /** Whether what isn't known yet is on its way. */
    isLoading: proxy !== undefined && known.problem === undefined && canBeRead,
    /**
     * Whether the connection has the type of the selection or, when nothing is
     * picked, any type that can be.
     */
    canBeRead,
    /** What can be picked. When the connection has none of it, `problem` says so. */
    offered,
    /** What keeps the editor from picking. */
    problem,
    /** Why the last question failed, for the short texts of `STOPPED`. */
    failure: known.problem,
    /** What picking something of another type corrects. */
    typeProblem,
    isTrying,
    retry,
  }
}
