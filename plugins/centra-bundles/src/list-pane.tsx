import type { Ref, RefObject } from 'react'
import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { Button } from 'ui/components/button'
import { MissingMark, MissingReason, NotSoldIn } from 'ui/components/marks'
import { Picture } from 'ui/components/picture'
import { Search } from 'ui/components/search'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from 'ui/components/select'
import { Skeleton } from 'ui/components/skeleton'
import { EmptyState, ErrorState } from 'ui/components/states'
import { RefreshCwIcon, TriangleAlertIcon } from 'ui/lib/icons'
import type { ProxyProblem } from 'ui/lib/proxy'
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

/** Next to a list that was already loaded, where there is only one line. */
const STOPPED: Record<ProxyProblem, string> = {
  down: 'The proxy stopped answering.',
  centra: 'Centra stopped answering.',
  storyblok: 'Storyblok stopped answering.',
  denied: 'The proxy refused access.',
  failed: 'The proxy failed.',
  gone: 'Centra has no such bundle.',
  // Trying again doesn't correct these, so they say who can.
  token: 'No preview token. Ask a space admin.',
  url: 'No proxy found. Ask your developer.',
  qa: 'QA isn’t set up. Ask your developer.',
  settings: 'Wrong proxy setup. Ask your developer.',
  unsupported: 'No bundle support. Ask your developer.',
}
const FOR_OTHERS: ProxyProblem[] = [
  'token',
  'url',
  'qa',
  'settings',
  'unsupported',
]

function Filters({ list }: ListProps) {
  return (
    <>
      <Select
        value={list.category}
        onValueChange={(value) => list.setCategory(value ?? ALL_CATEGORIES)}
      >
        <SelectTrigger
          aria-label="Category"
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="w-max min-w-(--anchor-width) max-w-(--available-width)">
          {[ALL_CATEGORIES, ...list.categories].map((category) => (
            <SelectItem
              key={category}
              value={category}
            >
              {category}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        items={ORDER_FILTERS}
        value={list.order}
        onValueChange={(value: OrderFilter | null) =>
          list.setOrder(value ?? 'all')
        }
      >
        <SelectTrigger
          aria-label="Bundle order"
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(ORDER_FILTERS).map(([value, label]) => (
            <SelectItem
              key={value}
              value={value}
            >
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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

/** One line that is always there: the count, the progress, or what failed. */
function Status({ list, onRetry }: ListProps & { onRetry: () => void }) {
  return (
    <div
      aria-live="polite"
      data-slot="status"
      className="mt-2 flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap px-4 text-muted-foreground text-xs tabular-nums"
    >
      {list.state === 'ready' && list.problem ? (
        <span className="flex items-center gap-1.5 text-destructive">
          <TriangleAlertIcon
            aria-hidden
            className="size-3.5 shrink-0"
          />
          {STOPPED[list.problem]}
          {!FOR_OTHERS.includes(list.problem) && (
            <button
              type="button"
              onClick={onRetry}
              className="relative rounded-sm font-medium underline underline-offset-2 before:absolute before:-inset-x-2.5 before:-inset-y-3.5 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              Try again
            </button>
          )}
        </span>
      ) : (
        statusOf(list)
      )}
    </div>
  )
}

/** The width of each name that is loading, so they don't look like a table. */
const LOADING_NAMES = [
  90, 137, 184, 121, 168, 105, 152, 199, 136, 183, 120, 167,
]

function LoadingRows() {
  return (
    <ul aria-hidden>
      {LOADING_NAMES.map((width) => (
        <li
          key={width}
          className="flex h-12 items-center gap-2.5 px-4"
        >
          <Skeleton className="size-8" />
          <Skeleton
            className="h-3.5"
            style={{ width }}
          />
        </li>
      ))}
    </ul>
  )
}

type RowProps = {
  row: Row
  isOpen: boolean
  onOpen: (id: number) => void
  onRemoveOrder: (id: number) => void
}

const rowLook = (isOpen: boolean) =>
  cn(
    'w-full rounded-lg px-3 text-left transition-[background-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2',
    isOpen
      ? 'bg-muted forced-colors:outline-2 forced-colors:-outline-offset-2'
      : 'hover:bg-accent active:bg-muted',
  )

/** Its button is next to the one that opens it, and not inside. */
function MissingRow({ row, isOpen, onOpen, onRemoveOrder }: RowProps) {
  return (
    <li className="relative px-1">
      <button
        type="button"
        data-bundle={row.id}
        aria-current={isOpen || undefined}
        onClick={() => onOpen(row.id)}
        className={cn(rowLook(isOpen), 'grid justify-items-start gap-1 py-2')}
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
  const { row, isOpen, onOpen } = props
  const { bundle } = row
  if (!bundle) return <MissingRow {...props} />
  return (
    <li className="px-1">
      <button
        type="button"
        data-bundle={row.id}
        aria-current={isOpen || undefined}
        onClick={() => onOpen(row.id)}
        className={cn(
          rowLook(isOpen),
          'flex min-h-12 items-center gap-2.5 py-1.5',
        )}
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
          <span className="shrink-0 font-medium text-success text-xs">
            Custom order
          </span>
        )}
      </button>
    </li>
  )
}

type Props = ListProps & {
  ref: Ref<HTMLDivElement>
  /** Where one pane is shown at a time, none is open next to the list. */
  open?: number
  onOpen: (id: number) => void
  onRemoveOrder: (id: number) => void
  searchRef: RefObject<HTMLInputElement | null>
  className?: string
}

/**
 * The search and the filters stay over the list. Where there is little height
 * they scroll with it, so the whole pane scrolls and not only the list.
 */
export function ListPane({
  ref,
  list,
  open,
  onOpen,
  onRemoveOrder,
  searchRef,
  className,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const fresh = useRef<HTMLButtonElement>(null)

  /** The other buttons for it go away, and the focus would go with them. */
  const refresh = () => {
    fresh.current?.focus({ preventScroll: true })
    list.refresh()
  }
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
    if (list.state === 'loading') return <LoadingRows />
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
              isOpen={row.id === open}
              onOpen={onOpen}
              onRemoveOrder={removeOrder}
            />
          ))}
        </ul>
        {list.next > 0 && (
          <div className="p-3">
            <Button
              variant="outline"
              className="w-full"
              onClick={showMore}
            >
              Show {list.next} more
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <div
      ref={ref}
      data-slot="list-pane"
      className={cn('flex shrink-0 flex-col short:overflow-y-auto', className)}
    >
      <search className="grid grid-cols-1 gap-2 px-3 pt-3 @xs:grid-cols-2">
        <div className="flex gap-2 @xs:col-span-2">
          <Search
            ref={searchRef}
            label="Search bundles"
            value={list.query}
            onValueChange={andScrollUp(list.setQuery)}
          />
          <Button
            ref={fresh}
            size="icon-field"
            variant="outline"
            aria-label="Get fresh data from Centra"
            aria-busy={list.isRefreshing}
            onClick={list.refresh}
          >
            <RefreshCwIcon
              className={cn(
                list.isRefreshing && 'animate-spin motion-reduce:animate-none',
              )}
            />
          </Button>
        </div>
        <Filters
          list={{
            ...list,
            setCategory: andScrollUp(list.setCategory),
            setOrder: andScrollUp(list.setOrder),
          }}
        />
      </search>
      <Status
        list={list}
        onRetry={refresh}
      />
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto border-t py-1 short:flex-none short:overflow-visible"
      >
        {rows()}
      </div>
    </div>
  )
}
