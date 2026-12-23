import type { KeyboardEvent, Ref } from 'react'
import { Button } from '#components/button'
import { NotSoldIn } from '#components/marks'
import { Placeholder } from '#components/placeholder'
import { Skeleton } from '#components/skeleton'
import { SortableList } from '#components/sortable-list'
import { EmptyState, ErrorState } from '#components/states'
import { ToggleGroup, ToggleGroupItem } from '#components/toggle-group'
import { ArrowLeftIcon, LayoutGridIcon, Rows3Icon } from '#lib/icons'
import {
  type Bundle,
  type Item,
  itemsOf,
  labelOf,
  plural,
  type Section,
} from './data'
import { useDemo } from './demo-context'
import { BundleCard, BundleRow } from './products'

export type View = 'rows' | 'pictures'

const GRID =
  'grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3 px-4 py-4 @3xl:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] @3xl:px-6'

/** As many products as fit on the screen while they load. */
const LOADING = 8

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
  return bundle.sections.map((section) => {
    const count = Math.min(section.products.length, LOADING)
    return (
      <div key={section.id}>
        <div
          aria-hidden
          className="flex h-10 items-center border-b bg-accent px-4 @3xl:px-6"
        >
          <Skeleton className="h-3.5 w-24" />
        </div>
        {view === 'rows' ? (
          <Placeholder
            label="Getting the products…"
            rows={count}
          />
        ) : (
          <div
            aria-hidden
            className={GRID}
          >
            {section.products.slice(0, count).map(({ id }) => (
              <LoadingCard key={id} />
            ))}
          </div>
        )}
      </div>
    )
  })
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
  const items = itemsOf(section, orders[bundle.id]?.[section.id])
  const Product = view === 'rows' ? BundleRow : BundleCard
  return (
    <section aria-label={section.name}>
      <div className="sticky top-0 z-1 flex h-10 items-center gap-2 border-b bg-accent px-4 @3xl:px-6">
        <h3 className="font-medium">{section.name}</h3>
        <span className="text-muted-foreground text-xs tabular-nums">
          {summaryOf(items)}
        </span>
      </div>
      <SortableList
        items={items}
        labelOf={labelOf}
        layout={view === 'rows' ? 'rows' : 'grid'}
        onReorder={(ids) => setSection(bundle, section.id, ids)}
        className={view === 'pictures' ? GRID : undefined}
      >
        {(item) => (
          <Product
            bundle={bundle}
            section={section.id}
            item={item}
          />
        )}
      </SortableList>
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
      <EmptyState
        title="This bundle has no products yet"
        action={
          <Button
            variant="outline"
            onClick={retry}
          >
            Get fresh data
          </Button>
        }
      >
        Add products to its sections in Centra. They appear here, ready to
        order.
      </EmptyState>
    )
  }
  if (states.bundle === 'error') {
    return (
      <ErrorState
        title="The bundle can’t be loaded"
        onRetry={retry}
      >
        Centra didn’t answer. The order you saved is safe.
      </ErrorState>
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
          <NotSoldIn markets={bundle.notIn ?? []} />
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
