import { cn } from 'cn'
import { ArrowLeftIcon, LayoutGridIcon, Rows3Icon } from 'lucide-react'
import { type KeyboardEvent, type Ref, useRef } from 'react'
import { Button } from '#components/button'
import { Skeleton } from '#components/skeleton'
import { ToggleGroup, ToggleGroupItem } from '#components/toggle-group'
import { announce } from './announce'
import {
  type Bundle,
  type Item,
  itemsOf,
  labelOf,
  plural,
  type Section,
} from './data'
import { useDemo } from './demo-context'
import { NotSoldIn } from './marks'
import { Message } from './message'
import { ProductCard, ProductRow } from './products'
import { SortArea } from './sort-area'
import { placeIn } from './sorting'

export type View = 'rows' | 'pictures'

const GRID =
  'grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3 px-4 py-4 @3xl:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] @3xl:px-6'

/** As many products as fit on the screen while they load. */
const LOADING = 8

function LoadingRow() {
  return (
    <div className="flex h-14 items-center gap-3 border-b pl-24">
      <Skeleton className="size-10" />
      <div className="grid min-w-0 flex-1 gap-1.5 pr-4">
        <Skeleton className="h-3.5 w-44 max-w-full" />
        <Skeleton className="h-3 w-24" />
      </div>
    </div>
  )
}

function LoadingCard() {
  return (
    <div className="grid gap-2 pb-6">
      <Skeleton className="aspect-square w-full rounded-lg" />
      <Skeleton className="h-3.5 w-4/5" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  )
}

function LoadingSections({ bundle, view }: { bundle: Bundle; view: View }) {
  const Product = view === 'rows' ? LoadingRow : LoadingCard
  return bundle.sections.map((section) => (
    <div
      key={section.id}
      aria-hidden
    >
      <div className="flex h-10 items-center border-b bg-accent px-4 @3xl:px-6">
        <Skeleton className="h-3.5 w-24" />
      </div>
      <div className={cn(view === 'pictures' && GRID)}>
        {section.products.slice(0, LOADING).map((product) => (
          <Product key={product.id} />
        ))}
      </div>
    </div>
  ))
}

const summaryOf = (items: Item[]) => {
  const count = (state: Item['state']) =>
    items.filter((item) => item.state === state).length
  const fresh = count('new')
  const missing = count('missing')
  return [
    plural(items.length, 'product'),
    fresh > 0 && `${fresh} new`,
    missing > 0 && `${missing} missing`,
  ]
    .filter(Boolean)
    .join(', ')
}

type SectionProps = { bundle: Bundle; section: Section; view: View }

function ProductSection({ bundle, section, view }: SectionProps) {
  const { orders, setSection } = useDemo()
  const list = useRef<HTMLOListElement>(null)
  const items = itemsOf(section, orders[bundle.id]?.[section.id])
  const ids = items.map((item) => item.id)

  const place = (id: number, position: number) => {
    const item = items.find((one) => one.id === id)
    const to = Math.max(1, Math.min(items.length, position)) - 1
    if (!item || ids[to] === id) return
    setSection(
      bundle,
      section.id,
      ids.filter((one) => one !== id).toSpliced(to, 0, id),
    )
    announce(`${labelOf(item)} moved to ${placeIn(to + 1, items.length)}`)
    // React moves the row, and a row that moves loses its focus.
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-position="${id}"]`)
        ?.focus(),
    )
  }

  const Product = view === 'rows' ? ProductRow : ProductCard
  return (
    <section aria-label={section.name}>
      <div className="sticky top-0 z-1 flex h-10 items-center gap-2 border-b bg-accent px-4 @3xl:px-6">
        <h3 className="font-medium">{section.name}</h3>
        <span className="text-muted-foreground text-xs tabular-nums">
          {summaryOf(items)}
        </span>
      </div>
      <SortArea
        items={items}
        isVertical={view === 'rows'}
        onOrder={(next) => setSection(bundle, section.id, next)}
      >
        <ol
          ref={list}
          className={cn(view === 'pictures' && GRID)}
        >
          {items.map((item, index) => (
            <Product
              key={item.id}
              bundle={bundle}
              section={section.id}
              item={item}
              index={index}
              total={items.length}
              onPlace={place}
            />
          ))}
        </ol>
      </SortArea>
    </section>
  )
}

function Products({ bundle, view }: { bundle: Bundle; view: View }) {
  const { states, retry } = useDemo()
  if (states.bundle === 'loading') {
    return (
      <LoadingSections
        bundle={bundle}
        view={view}
      />
    )
  }
  if (states.bundle === 'empty') {
    return (
      <Message
        title="This bundle has no products yet"
        text="Add products to its sections in Centra. They appear here, ready to order."
        action="Get fresh data"
        onAction={retry}
      />
    )
  }
  if (states.bundle === 'error') {
    return (
      <Message
        title="The bundle can’t be loaded"
        text="Centra didn’t answer. The order you saved is safe."
        action="Try again"
        onAction={retry}
      />
    )
  }
  return bundle.sections.map((section) => (
    <ProductSection
      key={section.id}
      bundle={bundle}
      section={section}
      view={view}
    />
  ))
}

type Props = {
  bundle: Bundle
  view: View
  onView: (view: View) => void
  onBack: () => void
  titleRef: Ref<HTMLHeadingElement>
  /** Shift and Tab on the title: the way back to the bundle's row. */
  onLeave: (event: KeyboardEvent) => void
}

export function BundlePane({
  bundle,
  view,
  onView,
  onBack,
  titleRef,
  onLeave,
}: Props) {
  const { orders, states, removeOrder } = useDemo()
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5 @3xl:px-6">
        <Button
          size="icon"
          variant="ghost"
          aria-label="All bundles"
          className="-ml-1.5 @3xl:hidden"
          onClick={onBack}
        >
          <ArrowLeftIcon />
        </Button>
        <div className="min-w-32 flex-1 @sm:min-w-48">
          <h2
            ref={titleRef}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Tab' && event.shiftKey) onLeave(event)
            }}
            className="w-fit rounded-sm font-medium text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {bundle.name}
          </h2>
          <NotSoldIn markets={bundle.notIn} />
        </div>
        <ToggleGroup
          aria-label="Show products as"
          value={[view]}
          onValueChange={([next]) => next && onView(next)}
        >
          <ToggleGroupItem value="rows">
            <Rows3Icon aria-hidden />
            Rows
          </ToggleGroupItem>
          <ToggleGroupItem value="pictures">
            <LayoutGridIcon aria-hidden />
            Pictures
          </ToggleGroupItem>
        </ToggleGroup>
        <Button
          variant="outline"
          disabled={!(bundle.id in orders) || states.bundle !== 'ready'}
          onClick={() => removeOrder(bundle.id, 'Back to Centra’s order')}
        >
          Reset to Centra’s order
        </Button>
      </div>
      <div
        aria-busy={states.bundle === 'loading'}
        className="min-h-0 flex-1 overflow-y-auto pb-6"
      >
        <Products
          bundle={bundle}
          view={view}
        />
      </div>
    </div>
  )
}
