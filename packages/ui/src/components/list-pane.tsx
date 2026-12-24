import { cn } from 'cn'
import { RefreshCwIcon, TriangleAlertIcon } from 'lucide-react'
import type * as React from 'react'
import { Button } from '#components/button'
import { Search } from '#components/search'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/select'
import { Skeleton } from '#components/skeleton'

/**
 * The left pane of a modal: a `ListSearch`, a `ListStatus` and a `ListScroller`.
 * The first two stay over the list. Where there is little height they scroll
 * with it, so the whole pane scrolls and not only the list.
 */
function ListPane({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="list-pane"
      className={cn('flex shrink-0 flex-col short:overflow-y-auto', className)}
      {...props}
    />
  )
}

function ListScroller({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="list-scroller"
      className={cn(
        'min-h-0 flex-1 overflow-y-auto border-t py-1 short:flex-none short:overflow-visible',
        className,
      )}
      {...props}
    />
  )
}

type ListSearchProps = Pick<
  React.ComponentProps<typeof Search>,
  'label' | 'value' | 'onValueChange' | 'maxLength'
> & {
  searchRef?: React.Ref<HTMLInputElement>
  /** The button for fresh data, which gets the focus of those that go away. */
  freshRef?: React.Ref<HTMLButtonElement>
  isRefreshing: boolean
  onRefresh: () => void
  /** Each `ListFilter`. */
  children?: React.ReactNode
}

/** The search, the button that asks for fresh data, and the filters. */
function ListSearch({
  searchRef,
  freshRef,
  isRefreshing,
  onRefresh,
  children,
  ...search
}: ListSearchProps) {
  return (
    <search className="grid grid-cols-1 gap-2 px-3 pt-3 @xs:grid-cols-2">
      <div className="flex gap-2 @xs:col-span-2">
        <Search
          ref={searchRef}
          {...search}
        />
        <Button
          ref={freshRef}
          size="icon-field"
          variant="outline"
          aria-label="Get fresh data from Centra"
          aria-busy={isRefreshing}
          onClick={onRefresh}
        >
          <RefreshCwIcon
            className={cn(
              isRefreshing && 'animate-spin motion-reduce:animate-none',
            )}
          />
        </Button>
      </div>
      {children}
    </search>
  )
}

type ListFilterProps<Value extends string> = {
  /** Its name for a screen reader: "Category". */
  label: string
  items: readonly { value: Value; label: string }[]
  value: Value
  onValueChange: (value: Value) => void
  disabled?: boolean
  className?: string
}

/** Its menu can be wider than the pane, for the long names of a store. */
function ListFilter<Value extends string>({
  label,
  items,
  value,
  onValueChange,
  disabled,
  className,
}: ListFilterProps<Value>) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next: Value | null) =>
        next !== null && onValueChange(next)
      }
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={label}
        className={cn('w-full', className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="w-max min-w-(--anchor-width) max-w-(--available-width)">
        {items.map((item) => (
          <SelectItem
            key={item.value}
            value={item.value}
          >
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

type ListStatusProps = React.ComponentProps<'div'> & {
  /** What failed while the list stays: one line, such as the ones of `STOPPED`. */
  problem?: string
  /** Without it, trying again can't correct the problem. */
  onRetry?: () => void
}

/** One line that is always there: the count, the progress, or what failed. */
function ListStatus({
  problem,
  onRetry,
  className,
  children,
  ...props
}: ListStatusProps) {
  return (
    <div
      aria-live="polite"
      data-slot="status"
      className={cn(
        'mt-2 flex h-6 shrink-0 items-center whitespace-nowrap px-4 text-muted-foreground text-xs tabular-nums',
        className,
      )}
      {...props}
    >
      {problem ? (
        <span className="text-destructive">
          <TriangleAlertIcon
            aria-hidden
            className="mr-1.5 inline size-3.5 align-text-bottom"
          />
          {problem}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="relative ml-1.5 whitespace-nowrap rounded-sm font-medium underline underline-offset-2 before:absolute before:-inset-x-2.5 before:-inset-y-3.5 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
            >
              Try again
            </button>
          )}
        </span>
      ) : (
        children
      )}
    </div>
  )
}

/** The width of each name that is loading, so they don't look like a table. */
const NAMES = [90, 137, 184, 121, 168, 105, 152, 199, 136, 183, 120, 167]

/** The rows of a list that is loading, with a picture and one line. */
function LoadingList() {
  return (
    <ul aria-hidden>
      {NAMES.map((width) => (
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

/** After the last row of a list that has more. */
function ShowMore(props: React.ComponentProps<typeof Button>) {
  return (
    <div className="p-3">
      <Button
        variant="outline"
        className="w-full"
        {...props}
      />
    </div>
  )
}

export {
  ListFilter,
  ListPane,
  ListScroller,
  ListSearch,
  ListStatus,
  LoadingList,
  ShowMore,
}
