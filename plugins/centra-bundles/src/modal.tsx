import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'
import { QaMark } from 'ui/components/marks'
import { ModalFrame } from 'ui/components/modal-frame'
import { EmptyState } from 'ui/components/states'
import { VersionLine } from 'ui/components/version-line'
import { announce } from 'ui/lib/announce'
import type { NewVersion } from 'ui/lib/new-version'
import type { AskProxy } from 'ui/lib/proxy'
import { cn } from 'ui/lib/utils'
import { BundlePane, type View } from './bundle-pane'
import { pathOf } from './bundles'
import { ListPane } from './list-pane'
import type { Options } from './options'
import type { BundleOrder } from './saved-orders'
import { useBundle } from './use-bundle'
import { type BundleList, useBundleList } from './use-bundle-list'
import type { OrderChanges } from './use-orders'

type BundlesProps = {
  ask: AskProxy
  orders: BundleOrder[]
  changes: OrderChanges
} & Pick<Options, 'show' | 'priceList'>

type Props = Omit<BundlesProps, 'ask'> & {
  /** None when there is a problem. */
  ask?: AskProxy
  /** What only an option or the saved data can correct. */
  problem?: string
  isQa: boolean
  version: string
  newVersion?: NewVersion
  onClose: () => void
}

export function Modal({
  ask,
  problem,
  isQa,
  version,
  newVersion,
  onClose,
  ...props
}: Props) {
  const search = useRef<HTMLInputElement>(null)
  return (
    <ModalFrame
      title="Bundle orders"
      mark={isQa && <QaMark />}
      initialFocus={search}
      onClose={onClose}
      footer={
        <VersionLine
          version={version}
          newVersion={newVersion}
        />
      }
    >
      {ask ? (
        <Bundles
          ask={ask}
          searchRef={search}
          {...props}
        />
      ) : (
        <EmptyState
          title="The bundles can’t be shown"
          className="flex-1"
        >
          {problem}
        </EmptyState>
      )}
    </ModalFrame>
  )
}

/** The modal is as wide as its page. In CSS it is `@3xl`. */
const BOTH_PANES = '(min-width: 48rem)'
const onWidth = (change: () => void) => {
  const query = matchMedia(BOTH_PANES)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}
const hasBothPanes = () => matchMedia(BOTH_PANES).matches

/** What scrolls in the list: the pane, or what is under its search. */
const scrollersOf = (pane: HTMLElement | null) =>
  pane ? [pane, ...pane.querySelectorAll<HTMLElement>(':scope > div')] : []

/** The list and the open bundle, one at a time where both don't fit. */
function Bundles({
  ask,
  orders,
  changes,
  show,
  priceList,
  searchRef,
}: BundlesProps & { searchRef: RefObject<HTMLInputElement | null> }) {
  const list = useBundleList(ask, orders)
  const pane = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  /**
   * The row that was opened, and where each scroller was, because a hidden one
   * can forget it.
   */
  const left = useRef<{ index: number; scroll: number[] }>({
    index: 0,
    scroll: [],
  })
  // What the editor opened.
  const [openedId, setOpenedId] = useState<number>()
  const opened = list.all.find(({ id }) => id === openedId)
  // Where there is room for both panes, the first bundle that can be ordered is
  // open from the start. Fresh data can have a newer one, and doesn't change it.
  const [firstId, setFirstId] = useState<number>()
  const first =
    list.all.find(({ id }) => id === firstId) ??
    list.all.find(({ bundle }) => bundle?.bundleType === 'flexible') ??
    list.all[0]
  if (firstId === undefined && first) setFirstId(first.id)
  const shown = opened ?? first

  const isNextToList = useSyncExternalStore(onWidth, hasBothPanes)

  const [view, setView] = useState<View>('rows')
  const isSeen = opened !== undefined || isNextToList
  const products = useBundle(
    ask,
    isSeen && shown?.bundle?.bundleType === 'flexible'
      ? pathOf(shown.id, { show, priceList })
      : undefined,
  )
  /** The editor asked for fresh data, and wasn't told yet that it is there. */
  const isAwaited = useRef(false)
  /** The line over the list says how both are, because only that one is always there. */
  const isRefreshing = list.isRefreshing || products.isRefreshing
  const both: BundleList = {
    ...list,
    isRefreshing,
    problem: isRefreshing
      ? undefined
      : (list.problem ?? (products.bundle && products.problem)),
    refresh: () => {
      if (isRefreshing) return
      if (list.state === 'ready') {
        isAwaited.current = true
        products.refresh()
      }
      list.refresh()
    },
  }
  // Once nothing is on its way, also when another bundle is open by then.
  const isReading = list.isRefreshing || products.isAsking
  const sayUpToDate = useEffectEvent(() => {
    // What failed is said by its own line or alert.
    const hasFailed = list.problem ?? products.problem
    if (isAwaited.current && !hasFailed) announce('The list is up to date')
    isAwaited.current = false
  })
  useEffect(() => {
    if (!isReading) sayUpToDate()
  }, [isReading])

  const rowOf = (id: number) =>
    pane.current?.querySelector<HTMLElement>(`[data-bundle="${id}"]`)

  const openBundle = (id: number) => {
    left.current = {
      index: list.rows.findIndex((row) => row.id === id),
      scroll: scrollersOf(pane.current).map((one) => one.scrollTop),
    }
    flushSync(() => setOpenedId(id))
    // Without this, the keyboard has the rest of the list before the bundle.
    title.current?.focus()
  }

  const restoreScroll = () => {
    // Next to an open bundle, the list was never hidden.
    if (isNextToList) return
    for (const [index, one] of scrollersOf(pane.current).entries()) {
      one.scrollTop = left.current.scroll[index] ?? 0
    }
  }
  const showList = () => {
    flushSync(() => setOpenedId(undefined))
    restoreScroll()
  }

  /** After the open bundle went away, and the focus with it. */
  const focusNext = (index: number) => {
    // The default bundle is open now, or only the list is there.
    title.current?.focus()
    if (document.activeElement === title.current) return
    const rows = pane.current?.querySelectorAll<HTMLElement>('[data-bundle]')
    ;(rows?.item(index) ?? rows?.item(index - 1) ?? searchRef.current)?.focus()
  }

  // Fresh data may not have them. They are forgotten, or they would open by
  // themselves when they come back.
  const isOpenedGone = opened?.id !== openedId
  const isFirstGone = first?.id !== firstId
  const forgetGone = useEffectEvent(() => {
    if (isFirstGone) setFirstId(first?.id)
    if (isOpenedGone) {
      setOpenedId(undefined)
      restoreScroll()
    }
    // The default bundle is only seen next to the list, when no other is open.
    const wasSeen = isOpenedGone || (isNextToList && !opened)
    if (wasSeen && document.activeElement === document.body) {
      focusNext(left.current.index)
    }
  })
  useLayoutEffect(() => {
    if (isOpenedGone || isFirstGone) forgetGone()
  }, [isOpenedGone, isFirstGone])

  return (
    <div className="flex min-w-0 flex-1">
      <ListPane
        ref={pane}
        list={both}
        open={isNextToList ? shown?.id : undefined}
        onOpen={openBundle}
        onRemoveOrder={changes.removeOrder}
        searchRef={searchRef}
        className={cn(
          'w-full @3xl:w-80 @3xl:border-r',
          opened && '@max-3xl:hidden',
        )}
      />
      <div className={cn('min-w-0 flex-1', !opened && '@max-3xl:hidden')}>
        {shown ? (
          <BundlePane
            key={shown.id}
            row={shown}
            order={orders.find(({ id }) => id === shown.id)}
            open={products}
            changes={changes}
            view={view}
            onView={setView}
            show={show}
            hasPrice={priceList !== undefined}
            titleRef={title}
            onBack={() => {
              showList()
              rowOf(shown.id)?.focus({ preventScroll: true })
            }}
            onLeave={(event) => {
              const row = rowOf(shown.id)
              // On a narrow screen the list is hidden, and has no focus.
              if (!row?.checkVisibility()) return
              event.preventDefault()
              row.focus()
            }}
            onRemoveOrder={() => {
              const index = list.rows.findIndex(({ id }) => id === shown.id)
              changes.removeOrder(shown.id)
              showList()
              focusNext(index)
            }}
          />
        ) : (
          <p className="grid h-full place-items-center p-6 text-muted-foreground">
            {list.state === 'ready' && 'The bundle you choose opens here.'}
          </p>
        )}
      </div>
    </div>
  )
}
