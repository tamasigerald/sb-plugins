import { cn } from 'cn'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { type Ref, useId, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '#components/button'
import {
  ListFilter,
  ListPane,
  ListScroller,
  ListSearch,
  ListStatus,
  ShowMore,
} from '#components/list-pane'
import type {
  PickerItem,
  PickerKind,
  PickerList,
  PickerTypes,
} from '#components/picker'
import { LoadingProduct, ProductRow } from '#components/product-row'
import { EmptyState, ErrorState } from '#components/states'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#components/tabs'
import { announce } from '#lib/announce'
import { listRow } from '#lib/list-row'
import { canTryAgain, PROXY_PROBLEMS, STOPPED } from '#lib/proxy'

/** What the proxy accepts. */
const LONGEST_SEARCH = 200

/** The width of each name that is loading, so they don't look like a table. */
const NAMES = [120, 167, 104, 151, 138, 175, 112, 159, 96, 143, 130, 170]

const ROW = 'flex min-h-14 items-center gap-3 py-1.5'
/** There is room for it: a result has nothing at its other end. */
const GAP = '@max-xs:gap-x-2.5'

/** Why nothing more can be picked. */
const fullText = (count: number, max: number) =>
  count === max
    ? `${count} of ${max} picked. Remove one to pick another.`
    : `Only ${max} allowed. Remove ${count - max + 1} to pick another.`

type RowProps = {
  item: PickerItem
  kind: PickerKind
  isPicked: boolean
  /** The ID of the text that says why it can't be picked. */
  blockedBy?: string
  onChange: (isPicked: boolean) => void
}

function ResultRow({ item, kind, isPicked, blockedBy, onChange }: RowProps) {
  const { name, detail, picture, price, notSoldIn } = item
  return (
    <li className="px-1">
      <label
        className={listRow(
          false,
          cn(
            ROW,
            // Two quick presses would select its text.
            'select-none has-focus-visible:outline-2 has-focus-visible:outline-ring has-focus-visible:-outline-offset-2',
            blockedBy &&
              'cursor-default! text-muted-foreground hover:bg-transparent active:bg-transparent [&_[data-slot=not-sold-in]]:text-muted-foreground [&_[data-slot=picture]]:opacity-50',
          ),
        )}
      >
        <span className="relative size-4.5 shrink-0">
          <input
            type="checkbox"
            data-result={item.id}
            checked={isPicked}
            // It keeps the focus, and says why.
            aria-disabled={blockedBy ? true : undefined}
            aria-describedby={blockedBy}
            onChange={(event) => onChange(event.target.checked)}
            className={cn(
              'peer block size-full cursor-[inherit] appearance-none rounded-sm border border-faint bg-background outline-none transition-[background-color,border-color] duration-150 ease-out checked:border-primary checked:bg-primary forced-colors:appearance-auto',
              blockedBy && 'border-border bg-muted',
            )}
          />
          <CheckIcon
            aria-hidden
            strokeWidth={3}
            className="pointer-events-none absolute inset-0 m-auto size-3.5 text-primary-foreground opacity-0 peer-checked:opacity-100 forced-colors:hidden"
          />
        </span>
        {/* The row measures itself with this, and not with the whole modal. */}
        <span className="@container min-w-0 flex-1">
          <ProductRow
            name={name}
            detail={detail}
            picture={picture}
            price={price}
            notSoldIn={notSoldIn}
            hasPicture={kind.hasPicture}
            className={GAP}
          />
        </span>
      </label>
    </li>
  )
}

function LoadingResults({ kind }: { kind: PickerKind }) {
  return (
    <ul aria-hidden>
      {NAMES.map((width) => (
        <li
          key={width}
          className="px-1"
        >
          <div className={cn(ROW, 'px-3')}>
            <span className="size-4.5 shrink-0 rounded-sm border" />
            <span className="@container min-w-0 flex-1">
              <LoadingProduct
                width={width}
                hasPicture={kind.hasPicture}
                hasPrice={kind.hasPrice}
                className={GAP}
              />
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

type Props = {
  ref?: Ref<HTMLDivElement>
  searchRef?: Ref<HTMLInputElement>
  /** The button that shows what is picked, where only one pane fits. */
  selectionRef?: Ref<HTMLButtonElement>
  kind: PickerKind
  types?: PickerTypes
  list: PickerList
  /** The IDs, or none when what is picked is of another kind. */
  picked: ReadonlySet<number>
  /** All that is picked. */
  count: number
  /** Not when what is picked is of another kind. */
  max?: number
  onPick: (item: PickerItem) => void
  onRemove: (item: PickerItem) => void
  onShowSelection: () => void
  className?: string
}

/** What can be picked, with its search, its filters and its pages. */
export function PickerResults({
  ref,
  searchRef,
  selectionRef,
  kind,
  types,
  list,
  picked,
  count,
  max,
  onPick,
  onRemove,
  onShowSelection,
  className,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const fresh = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const whyFullId = useId()
  const { one, many } = kind

  const isFull = max !== undefined && count >= max
  const whyFull = isFull ? fullText(count, max) : undefined

  /** The other buttons for it go away, and the focus would go with them. */
  const andFocusFresh = (change: () => void) => () => {
    fresh.current?.focus({ preventScroll: true })
    change()
  }
  /** What was in view isn't in the new list. */
  const andScrollUp =
    <Value,>(change: (value: Value) => void) =>
    (value: Value) => {
      change(value)
      scroller.current?.scrollTo?.({ top: 0 })
    }
  const clear = () => {
    flushSync(list.clear)
    // This button goes away, and the focus would go with it.
    search.current?.focus()
  }

  /** Where the next page starts, once it was asked for. */
  const nextPage = useRef<number>(undefined)
  const showMore = () => {
    nextPage.current = list.items.length
    list.showMore()
  }
  useLayoutEffect(() => {
    const index = nextPage.current
    if (index === undefined || list.items.length <= index) return
    nextPage.current = undefined
    // Unless the editor went somewhere else meanwhile.
    const { activeElement } = document
    const isHere =
      activeElement === document.body ||
      activeElement?.matches('[data-slot=show-more]')
    if (!isHere) return
    scroller.current
      ?.querySelectorAll<HTMLElement>('[data-result]')
      .item(index)
      ?.focus()
  }, [list.items])

  const status = () => {
    if (list.state === 'error') return ''
    if (list.isSearching) return `Getting the ${many}…`
    if (list.isRefreshing) return 'Getting fresh data…'
    if (whyFull) return whyFull
    if (list.total === 0 && !list.isFiltered) return `No ${many}`
    return `${list.total} ${list.total === 1 ? one : many}`
  }
  // While the results stay. Without them, the error takes their place.
  const problem = list.state === 'ready' ? list.problem : undefined

  const failure = () => {
    if (list.problem === 'unsupported') {
      const isFilter = list.filters.some(
        ({ value, items }) => value !== items[0]?.value,
      )
      return isFilter ? (
        <EmptyState
          role="alert"
          title={`The ${many} can’t be filtered`}
          action={
            <Button
              variant="outline"
              onClick={clear}
            >
              Clear search and filters
            </Button>
          }
        >
          This store’s Centra doesn’t take these filters. Ask your developer to
          turn them on.
        </EmptyState>
      ) : (
        <EmptyState
          role="alert"
          title={`The ${many} can’t be loaded`}
        >
          {`No ${many} without the Storefront API. Ask your developer.`}
        </EmptyState>
      )
    }
    return (
      <ErrorState
        title={`The ${many} can’t be loaded`}
        onRetry={andFocusFresh(list.retry)}
      >
        {PROXY_PROBLEMS[list.problem ?? 'failed']}
        {count > 0 && ' What you picked is safe.'}
      </ErrorState>
    )
  }

  const results = () => {
    if (list.state === 'loading') return <LoadingResults kind={kind} />
    if (list.state === 'error') return failure()
    if (list.items.length === 0) {
      return list.isFiltered ? (
        <EmptyState
          title={`No ${one} matches`}
          action={
            <Button
              variant="outline"
              onClick={clear}
            >
              {list.filters.length > 0
                ? 'Clear search and filters'
                : 'Clear search'}
            </Button>
          }
        >
          {list.filters.length > 0
            ? 'Try another word, or remove the filters.'
            : 'Try another word.'}
        </EmptyState>
      ) : (
        <EmptyState
          title={`Centra has no ${many} yet`}
          action={
            <Button
              variant="outline"
              onClick={andFocusFresh(list.refresh)}
            >
              Get fresh data
            </Button>
          }
        >
          {`Create a ${one} in Centra, then get fresh data here.`}
        </EmptyState>
      )
    }
    return (
      <>
        <ul
          aria-label={`${many.charAt(0).toUpperCase()}${many.slice(1)}`}
          aria-busy={list.isSearching}
        >
          {list.items.map((item) => {
            const isPicked = picked.has(item.id)
            return (
              <ResultRow
                key={item.id}
                item={item}
                kind={kind}
                isPicked={isPicked}
                blockedBy={isFull && !isPicked ? whyFullId : undefined}
                onChange={(isNow) => {
                  if (!isNow) onRemove(item)
                  else if (whyFull) announce(whyFull)
                  else onPick(item)
                }}
              />
            )
          })}
        </ul>
        {list.next > 0 && !list.isSearching && (
          <ShowMore
            data-slot="show-more"
            aria-busy={list.isGettingMore}
            onClick={showMore}
          >
            {list.isGettingMore ? 'Getting more…' : `Show ${list.next} more`}
          </ShowMore>
        )}
      </>
    )
  }

  const pane = (
    <>
      <ListSearch
        searchRef={(element) => {
          search.current = element
          if (typeof searchRef === 'function') searchRef(element)
          else if (searchRef) searchRef.current = element
        }}
        freshRef={fresh}
        label={`Search ${many}`}
        maxLength={LONGEST_SEARCH}
        value={list.query}
        onValueChange={andScrollUp(list.setQuery)}
        isRefreshing={list.isRefreshing}
        onRefresh={list.refresh}
      >
        {list.filters.map((filter, index) => (
          <ListFilter
            key={filter.name}
            {...filter}
            onValueChange={andScrollUp(filter.onValueChange)}
            // The first one takes the place that would be empty in the last line.
            className={cn(
              index === 0 && list.filters.length % 2 === 1 && '@xs:col-span-2',
            )}
          />
        ))}
      </ListSearch>
      <div className="flex shrink-0 items-center @max-3xl:mt-3 @max-3xl:mb-2 @max-3xl:gap-2 @max-3xl:pr-3">
        <ListStatus
          problem={problem && STOPPED[problem]}
          onRetry={
            problem && canTryAgain(problem)
              ? andFocusFresh(list.retry)
              : undefined
          }
          // Next to the button it has two lines.
          className="min-w-0 flex-1 @max-3xl:mt-0 @max-3xl:h-11 @max-3xl:whitespace-normal @max-3xl:pr-0"
        >
          <span>{status()}</span>
        </ListStatus>
        <Button
          ref={selectionRef}
          size="sm"
          variant="outline"
          className="pr-1.5 tabular-nums @3xl:hidden"
          onClick={onShowSelection}
        >
          {count} picked
          <span className="sr-only">, show the selection</span>
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
      <ListScroller ref={scroller}>{results()}</ListScroller>
      {whyFull && (
        // The rows are always described by it. It is only seen while an error has
        // its place over them, and there it moves nothing.
        <p
          id={whyFullId}
          hidden={!problem}
          className="shrink-0 border-t bg-background px-4 py-2 text-muted-foreground text-xs tabular-nums short:sticky short:bottom-0"
        >
          {whyFull}
        </p>
      )}
    </>
  )

  return (
    <ListPane
      ref={ref}
      // No result stops under the line that sticks to the bottom.
      className={cn(whyFull && problem && 'short:scroll-pb-16', className)}
    >
      {types ? (
        <Tabs
          value={types.value}
          onValueChange={types.onValueChange}
          className="flex min-h-0 flex-1 flex-col gap-0 short:flex-none"
        >
          <TabsList
            aria-label="What to pick"
            className="shrink-0 scroll-px-4 gap-4 px-4 pt-1"
          >
            {types.items.map(({ value, label }) => (
              <TabsTrigger
                key={value}
                value={value}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* One panel for the open type: the search keeps its place. */}
          <TabsContent
            key="panel"
            value={types.value}
            tabIndex={-1}
            className="flex min-h-0 flex-1 flex-col short:flex-none"
          >
            {pane}
          </TabsContent>
        </Tabs>
      ) : (
        pane
      )}
    </ListPane>
  )
}
