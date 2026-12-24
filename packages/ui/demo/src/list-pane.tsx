import type { RefObject } from 'react'
import { Button } from '#components/button'
import { MissingMark, MissingReason, NotSoldIn } from '#components/marks'
import { Picture } from '#components/picture'
import { Search } from '#components/search'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/select'
import { Skeleton } from '#components/skeleton'
import { EmptyState } from '#components/states'
import { RefreshCwIcon, TriangleAlertIcon } from '#lib/icons'
import { cn } from '#lib/utils'
import { categories, isFixed, plural } from './data'
import { useDemo } from './demo-context'
import {
  type BundleList,
  ORDER_FILTERS,
  type OrderFilter,
  type Row,
} from './use-bundle-list'

type ListProps = { list: BundleList }

function Filters({ list }: ListProps) {
  return (
    <>
      <Select
        value={list.category}
        onValueChange={(value) => list.setCategory(value ?? 'all')}
      >
        <SelectTrigger
          aria-label="Category"
          className="w-full"
        >
          <SelectValue>
            {(value: string) => (value === 'all' ? 'All categories' : value)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All categories</SelectItem>
          {categories.map((category) => (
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

const statusOf = (list: BundleList) => {
  if (list.state === 'loading') return 'Getting the bundles…'
  if (list.isRefreshing) return 'Getting fresh data…'
  if (list.state === 'empty') return 'No bundles'
  return plural(list.total, 'bundle')
}

/** One line that is always there: the count, the progress, or what failed. */
function Status({ list }: ListProps) {
  const { retry } = useDemo()
  return (
    <div
      aria-live="polite"
      className="mt-2 flex h-6 items-center gap-1.5 px-4 text-muted-foreground text-xs tabular-nums"
    >
      {list.state === 'error' ? (
        <span className="flex items-center gap-1.5 text-destructive">
          <TriangleAlertIcon
            aria-hidden
            className="size-3.5 shrink-0"
          />
          Centra stopped answering.
          <button
            type="button"
            onClick={retry}
            className="relative rounded-sm font-medium underline underline-offset-2 before:absolute before:-inset-x-2.5 before:-inset-y-3.5"
          >
            Try again
          </button>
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

function MissingRow({ row }: { row: Row }) {
  const { removeOrder } = useDemo()
  return (
    <li className="mx-1 grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 px-3 py-2">
      <p className="font-medium">{row.name}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          removeOrder(row.id, `The order of bundle ${row.id} was removed`)
        }
      >
        Remove order
      </Button>
      <div className="col-span-2 grid gap-1">
        <MissingMark />
        <p className="text-pretty text-muted-foreground text-xs">
          <MissingReason />
        </p>
      </div>
    </li>
  )
}

type RowProps = { row: Row; isOpen: boolean; onOpen: (id: number) => void }

function BundleRow({ row, isOpen, onOpen }: RowProps) {
  const { bundle } = row
  if (!bundle) return <MissingRow row={row} />

  const isOrderable = !isFixed(bundle)
  const layout =
    'flex min-h-12 w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left'
  const content = (
    <>
      <Picture
        src={bundle.sections[0]?.products[0]?.picture}
        className="size-8"
      />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2">{row.name}</span>
        {!isOrderable && (
          <span className="block text-muted-foreground text-xs">
            Nothing to order: one product per section
          </span>
        )}
        <NotSoldIn markets={bundle.notIn ?? []} />
      </span>
      {row.hasOrder && (
        <span className="shrink-0 font-medium text-success text-xs">
          Custom order
        </span>
      )}
    </>
  )
  return (
    <li className="px-1">
      {isOrderable ? (
        <button
          type="button"
          data-bundle={row.id}
          aria-current={isOpen || undefined}
          onClick={() => onOpen(row.id)}
          className={cn(
            layout,
            'focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2',
            isOpen
              ? '@max-3xl:hover:bg-accent @3xl:bg-muted @3xl:forced-colors:outline-2 @3xl:forced-colors:-outline-offset-2'
              : 'hover:bg-accent',
          )}
        >
          {content}
        </button>
      ) : (
        <div className={layout}>{content}</div>
      )}
    </li>
  )
}

function Rows({ list, open, onOpen, searchRef }: Omit<Props, 'className'>) {
  if (list.state === 'loading') return <LoadingRows />
  if (list.state === 'empty') {
    return (
      <EmptyState
        title="Centra has no bundles yet"
        action={
          <Button
            variant="outline"
            onClick={list.refresh}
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
      <ul>
        {list.rows.map((row) => (
          <BundleRow
            key={row.id}
            row={row}
            isOpen={row.id === open}
            onOpen={onOpen}
          />
        ))}
      </ul>
      {list.next > 0 && (
        <div className="p-3">
          <Button
            variant="outline"
            className="w-full"
            onClick={list.showMore}
          >
            Show {list.next} more
          </Button>
        </div>
      )}
    </>
  )
}

type Props = ListProps & {
  open: number | null
  onOpen: (id: number) => void
  searchRef: RefObject<HTMLInputElement | null>
  className?: string
}

export function ListPane({ list, open, onOpen, searchRef, className }: Props) {
  return (
    <div className={cn('flex shrink-0 flex-col', className)}>
      <search className="grid gap-2 px-3 pt-3 @xs:grid-cols-2">
        <div className="flex gap-2 @xs:col-span-2">
          <Search
            ref={searchRef}
            label="Search bundles"
            value={list.query}
            onValueChange={list.setQuery}
          />
          <Button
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
        <Filters list={list} />
      </search>
      <Status list={list} />
      <div className="min-h-0 flex-1 overflow-y-auto border-t py-1">
        <Rows
          list={list}
          open={open}
          onOpen={onOpen}
          searchRef={searchRef}
        />
      </div>
    </div>
  )
}
