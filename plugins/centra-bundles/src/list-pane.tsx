import type { Ref, RefObject } from 'react'
import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { Button } from 'ui/components/button'
import {
  ListFilter,
  ListScroller,
  ListSearch,
  ListStatus,
  LoadingList,
  ListPane as Pane,
  ShowMore,
} from 'ui/components/list-pane'
import { MissingMark, MissingReason, NotSoldIn } from 'ui/components/marks'
import { Picture } from 'ui/components/picture'
import { EmptyState, ErrorState } from 'ui/components/states'
import { listRow } from 'ui/lib/list-row'
import { canTryAgain, type ProxyProblem, STOPPED } from 'ui/lib/proxy'
import { cn } from 'ui/lib/utils'
import { PROXY_PROBLEMS } from './proxy'
import {
  ALL_CATEGORIES,
  type BundleList,
  ORDER_FILTERS,
  type OrderFilter,
  type Row,
} from './use-bundle-list'

type ListProps = { list: BundleList }

/** With what these two mean for a bundle. */
const STOPPED_BUNDLES: Record<ProxyProblem, string> = {
  ...STOPPED,
  gone: 'Centra has no such bundle.',
  unsupported: 'No bundle support. Ask your developer.',
}

const toItems = (names: string[]) =>
  names.map((name) => ({ value: name, label: name }))

function Filters({ list }: ListProps) {
  return (
    <>
      <ListFilter
        label="Category"
        items={toItems([ALL_CATEGORIES, ...list.categories])}
        value={list.category}
        onValueChange={list.setCategory}
      />
      <ListFilter
        label="Bundle order"
        items={Object.entries(ORDER_FILTERS).map(([value, label]) => ({
          value: value as OrderFilter,
          label,
        }))}
        value={list.order}
        onValueChange={list.setOrder}
      />
    </>
  )
}

const statusOf = ({ state, isRefreshing, total, all }: BundleList) => {
  if (state === 'loading') return 'Getting the bundles…'
  if (state === 'error') return ''
  if (isRefreshing) return 'Getting fresh data…'
  if (all.length === 0) return 'No bundles'
  return `${total} bundle${total === 1 ? '' : 's'}`
}

type RowProps = {
  row: Row
  /** "3 new, 1 missing", when Centra changed the bundle after it was ordered. */
  changes?: string
  isOpen: boolean
  onOpen: (id: number) => void
  onRemoveOrder: (id: number) => void
}

/** Its button is next to the one that opens it, and not inside. */
function MissingRow({ row, isOpen, onOpen, onRemoveOrder }: RowProps) {
  return (
    <li className="relative px-1">
      <button
        type="button"
        data-bundle={row.id}
        aria-current={isOpen || undefined}
        onClick={() => onOpen(row.id)}
        className={listRow(isOpen, 'grid justify-items-start gap-1 py-2')}
      >
        <span className="flex min-h-7 items-center pr-30 font-medium pointer-coarse:min-h-11">
          {row.name}
        </span>{' '}
        <MissingMark />{' '}
        {/* The open bundle says it too, where there is no height for it here. */}
        <span className="short:hidden text-pretty text-muted-foreground text-xs">
          <MissingReason />
        </span>
      </button>
      <Button
        size="sm"
        variant="outline"
        aria-label={`Remove order of bundle ${row.id}`}
        className="absolute top-2 right-4"
        onClick={() => onRemoveOrder(row.id)}
      >
        Remove order
      </Button>
    </li>
  )
}

function BundleRow(props: RowProps) {
  const { row, changes, isOpen, onOpen } = props
  const { bundle } = row
  if (!bundle) return <MissingRow {...props} />
  return (
    <li className="px-1">
      <button
        type="button"
        data-bundle={row.id}
        aria-current={isOpen || undefined}
        onClick={() => onOpen(row.id)}
        className={listRow(isOpen, 'flex min-h-12 items-center gap-2.5 py-1.5')}
      >
        <Picture
          src={bundle.picture?.url}
          className="size-8"
        />
        {/* The spaces separate the texts in the name that a screen reader reads. */}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 wrap-anywhere">{row.name}</span>{' '}
          {bundle.bundleType === 'fixed' && (
            <span className="block short:line-clamp-1 text-muted-foreground text-xs">
              Nothing to order: one product per section
            </span>
          )}{' '}
          {/* The open bundle has all of them, where there is no height here. */}
          <NotSoldIn
            markets={(bundle.hiddenInMarkets ?? []).map(({ name }) => name)}
            className="short:line-clamp-1"
          />
        </span>{' '}
        {row.hasOrder && (
          // As wide as "99 new, 99 missing" from the start, and as high without
          // the count as with it, so that nothing moves when the count arrives.
          // A fixed bundle never has a count.
          <span
            className={cn(
              'shrink-0 text-right text-xs',
              bundle.bundleType === 'flexible' && 'min-w-26',
            )}
          >
            <span className="block font-medium text-success">Custom order</span>
            {changes && (
              <>
                {' '}
                <span className="-mb-4 block text-muted-foreground tabular-nums">
                  {changes}
                </span>
              </>
            )}
          </span>
        )}
      </button>
    </li>
  )
}

type Props = ListProps & {
  ref: Ref<HTMLDivElement>
  /** By the ID of each bundle, what its row says that changed in Centra. */
  changes: ReadonlyMap<number, string>
  /** What the line over the list offers after an error. */
  onTryAgain: () => void
  /** Where one pane is shown at a time, none is open next to the list. */
  open?: number
  onOpen: (id: number) => void
  onRemoveOrder: (id: number) => void
  searchRef: RefObject<HTMLInputElement | null>
  className?: string
}

/** The search, the filters and the bundles. */
export function ListPane({
  ref,
  list,
  changes,
  onTryAgain,
  open,
  onOpen,
  onRemoveOrder,
  searchRef,
  className,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const fresh = useRef<HTMLButtonElement>(null)

  /** The other buttons for it go away, and the focus would go with them. */
  const andFocusFresh = (ask: () => void) => () => {
    fresh.current?.focus({ preventScroll: true })
    ask()
  }
  const refresh = andFocusFresh(list.refresh)
  /** What was in view isn't in the new list. */
  const andScrollUp =
    <Value,>(change: (value: Value) => void) =>
    (value: Value) => {
      change(value)
      scroller.current?.scrollTo?.({ top: 0 })
    }
  const buttonAt = (index: number) =>
    scroller.current?.querySelectorAll<HTMLElement>('[data-bundle]').item(index)

  const showMore = () => {
    const { length } = list.rows
    flushSync(list.showMore)
    buttonAt(length)?.focus()
  }
  /** The bundle that takes its place has the focus. */
  const removeOrder = (id: number) => {
    const index = list.rows.findIndex((row) => row.id === id)
    flushSync(() => onRemoveOrder(id))
    const next = buttonAt(index) ?? buttonAt(index - 1) ?? fresh.current
    next?.focus()
  }

  const rows = () => {
    if (list.state === 'loading') return <LoadingList />
    if (list.state === 'error') {
      return (
        <ErrorState
          title="The bundles can’t be loaded"
          onRetry={refresh}
        >
          {PROXY_PROBLEMS[list.problem ?? 'failed']}
        </ErrorState>
      )
    }
    if (list.all.length === 0) {
      return (
        <EmptyState
          title="Centra has no bundles yet"
          action={
            <Button
              variant="outline"
              onClick={refresh}
            >
              Get fresh data
            </Button>
          }
        >
          Create a bundle in Centra, then get fresh data here.
        </EmptyState>
      )
    }
    if (list.total === 0) {
      return (
        <EmptyState
          title="No bundle matches"
          action={
            <Button
              variant="outline"
              onClick={() => {
                list.clear()
                // This button goes away, and the focus would go with it.
                searchRef.current?.focus()
              }}
            >
              Clear search and filters
            </Button>
          }
        >
          Try another word, or remove the filters.
        </EmptyState>
      )
    }
    return (
      <>
        <ul aria-label="Bundles">
          {list.rows.map((row) => (
            <BundleRow
              key={row.id}
              row={row}
              changes={changes.get(row.id)}
              isOpen={row.id === open}
              onOpen={onOpen}
              onRemoveOrder={removeOrder}
            />
          ))}
        </ul>
        {list.next > 0 && (
          <ShowMore onClick={showMore}>Show {list.next} more</ShowMore>
        )}
      </>
    )
  }

  const problem = list.state === 'ready' ? list.problem : undefined
  return (
    <Pane
      ref={ref}
      className={className}
    >
      <ListSearch
        searchRef={searchRef}
        freshRef={fresh}
        label="Search bundles"
        value={list.query}
        onValueChange={andScrollUp(list.setQuery)}
        isRefreshing={list.isRefreshing}
        onRefresh={list.refresh}
      >
        <Filters
          list={{
            ...list,
            setCategory: andScrollUp(list.setCategory),
            setOrder: andScrollUp(list.setOrder),
          }}
        />
      </ListSearch>
      <ListStatus
        problem={problem && STOPPED_BUNDLES[problem]}
        onRetry={
          problem && canTryAgain(problem)
            ? andFocusFresh(onTryAgain)
            : undefined
        }
      >
        {statusOf(list)}
      </ListStatus>
      <ListScroller ref={scroller}>{rows()}</ListScroller>
    </Pane>
  )
}
