import { cn } from 'cn'
import { type Ref, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { PickerResults } from '#components/picker-results'
import { PickerSelection } from '#components/picker-selection'
import { useListScroll } from '#hooks/use-list-scroll'
import type { ProxyProblem } from '#lib/proxy'

/** The words of a type, and what its items have. */
export type PickerKind = {
  /** "product" */
  one: string
  /** "products" */
  many: string
  hasPicture: boolean
  /** Whether its items come with their price, which can have its own line. */
  hasPrice: boolean
}

/** An item that can be picked. */
export type PickerItem = {
  id: number
  name: string
  /** Its name for a screen reader, with what tells it apart from another one. */
  label: string
  detail?: string
  picture?: string
  price?: string
  notSoldIn?: string[]
}

export type PickedItem =
  (PickerItem & { mark?: 'missing'; isLoading?: false }) | LoadingItem

/** Its data is on its way. The name is there when the story has it. */
type LoadingItem = Pick<PickerItem, 'id' | 'label'> & {
  name?: string
  mark?: undefined
  isLoading: true
}

/** What an editor can choose from. Only for more than one. */
export type PickerTypes = {
  items: { value: string; label: string }[]
  value: string
  onValueChange: (value: string) => void
}

type PickerFilter = {
  name: string
  /** For a screen reader: "Category". */
  label: string
  /** The first one filters nothing: "All categories". */
  items: { value: string; label: string }[]
  value: string
  onValueChange: (value: string) => void
  /** The store has nothing to filter by. */
  disabled?: boolean
}

/** What can be picked. The plugin searches and reads it. */
export type PickerList = {
  /** Whether there are results, even the ones of the search before. */
  state: 'loading' | 'error' | 'ready'
  /** Other results are on their way. */
  isSearching: boolean
  /** The same ones are, with fresh data. */
  isRefreshing: boolean
  /** Why the last question failed. */
  problem?: ProxyProblem
  refresh: () => void
  /** What failed, again. */
  retry: () => void

  query: string
  setQuery: (query: string) => void
  /** Only the ones that the connection supports. */
  filters: PickerFilter[]
  /** Whether a search or a filter leaves something out. */
  isFiltered: boolean
  /** The search and the filters. */
  clear: () => void

  items: PickerItem[]
  /** In all the pages. */
  total: number
  /** How many the next page has. */
  next: number
  isGettingMore: boolean
  showMore: () => void
}

/** Nothing more can be picked, for a reason that isn't how many are. */
export type PickerFull = {
  /** What to do about it. It takes the place of the count of the results. */
  text: string
  /** The IDs that still can be, such as the ones that are elsewhere already. */
  except: ReadonlySet<number>
}

/** What the plugin says of all that is picked, in a line over it. */
export type PickerNotice = {
  text: string
  /** Nothing, when there is nothing to do about it. */
  look?: 'warning' | 'error' | 'success'
  /**
   * What there is to do, in two or three words: "2 to update". Where only the
   * results are seen, the button that opens the selection has it.
   */
  short?: string
  action?: {
    /** Short, because its room is always the same: "Update" or "Updating…". */
    label: string
    /** A press does nothing, and the focus stays. */
    isBusy: boolean
    onPress: () => void
  }
}

export type PickerProps<Item extends PickerItem = PickerItem> = {
  /** The search, to give it the focus when the modal opens. */
  searchRef?: Ref<HTMLInputElement>
  /** What the results are. */
  kind: PickerKind
  /** Without them, there is nothing to choose: only products, for example. */
  types?: PickerTypes
  list: Omit<PickerList, 'items'> & { items: Item[] }
  /** What is picked, in its order. */
  picked: PickedItem[]
  /** What the picked ones are, when it isn't what the results are. */
  pickedKind?: PickerKind
  /**
   * The most that can be picked. What is of another kind doesn't count, because
   * picking a result replaces it.
   */
  max?: number
  full?: PickerFull
  /** What is wrong with how many are picked: "Pick 1 more." */
  pickedProblem?: string
  /** Its line has the same height with any text. */
  pickedNotice?: PickerNotice
  onPick: (item: Item) => void
  onRemove: (item: Pick<PickerItem, 'id' | 'label'>) => void
  /** The IDs are all the picked ones, in their new order. */
  onReorder: (ids: number[]) => void
}

/**
 * Picks items from a catalogue and puts them in order. It goes in a `ModalFrame`.
 * The results and the selection are side by side, or one at a time where both
 * don't fit. The plugin gives it the data, and keeps what is picked.
 */
export function Picker<Item extends PickerItem>({
  searchRef,
  kind,
  types,
  list,
  picked,
  pickedKind = kind,
  max,
  full,
  pickedProblem,
  pickedNotice,
  onPick,
  onRemove,
  onReorder,
}: PickerProps<Item>) {
  const [isSelectionOpen, setIsSelectionOpen] = useState(false)
  const pane = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const selection = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const scroll = useListScroll(pane)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another kind is another list
  useLayoutEffect(() => scroll.reset(), [kind.one])

  const showSelection = () => {
    scroll.keep()
    flushSync(() => setIsSelectionOpen(true))
    title.current?.focus()
  }
  const showResults = () => {
    flushSync(() => setIsSelectionOpen(false))
    scroll.restore()
    opener.current?.focus({ preventScroll: true })
  }

  const pick = (item: Item) => {
    flushSync(() => onPick(item))
    // It is the last one, which can be out of view.
    selection.current
      ?.querySelector('[data-slot=sortable-item]:last-child')
      ?.scrollIntoView({ block: 'nearest' })
  }
  const removePicked = (item: PickedItem) => {
    const hadFocus = document.activeElement !== document.body
    flushSync(() => onRemove(item))
    // The list gives it to the handle of the next item, unless less than two are
    // left: the only one has nothing to order.
    if (hadFocus && document.activeElement === document.body)
      title.current?.focus()
  }

  return (
    <div className="flex min-w-0 flex-1">
      <PickerResults
        ref={pane}
        searchRef={searchRef}
        selectionRef={opener}
        kind={kind}
        types={types}
        list={list}
        picked={
          new Set(pickedKind === kind ? picked.map(({ id }) => id) : undefined)
        }
        count={picked.length}
        max={pickedKind === kind ? max : undefined}
        full={full}
        notice={pickedNotice}
        // The results are the items of the same list.
        onPick={(item) => pick(item as Item)}
        onRemove={onRemove}
        onShowSelection={showSelection}
        className={cn(
          'w-full @3xl:w-80 @3xl:border-r',
          isSelectionOpen && '@max-3xl:hidden',
        )}
      />
      <PickerSelection
        titleRef={title}
        listRef={selection}
        kind={pickedKind}
        items={picked}
        max={max}
        problem={pickedProblem}
        notice={pickedNotice}
        onNoticeDone={() => title.current?.focus()}
        onReorder={onReorder}
        onRemove={removePicked}
        onBack={showResults}
        className={cn('flex-1', !isSelectionOpen && '@max-3xl:hidden')}
      />
    </div>
  )
}
