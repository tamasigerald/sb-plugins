import type { KeyboardEvent, Ref } from 'react'
import { Button } from '#components/button'
import { NotSoldIn } from '#components/marks'
import { Placeholder } from '#components/placeholder'
import { SectionHeader } from '#components/section-header'
import { SortableList } from '#components/sortable-list'
import { EmptyState, ErrorState } from '#components/states'
import { ToggleGroup, ToggleGroupItem } from '#components/toggle-group'
import { ArrowLeftIcon, LayoutGridIcon, Rows3Icon } from '#lib/icons'
import { GRID } from '#lib/sortable'
import { type Bundle, itemsOf, labelOf, type Section, summaryOf } from './data'
import { useDemo } from './demo-context'
import { BundleCard, BundleRow } from './products'

export type View = 'rows' | 'pictures'

/** As many products as fit on the screen while they load. */
const LOADING = 8

const layoutOf = (view: View) => (view === 'rows' ? 'rows' : 'grid')

function LoadingSections({ bundle, view }: { bundle: Bundle; view: View }) {
  return bundle.sections.map((section) => (
    <div key={section.id}>
      <SectionHeader />
      <Placeholder
        label="Getting the products…"
        count={Math.min(section.products.length, LOADING)}
        layout={layoutOf(view)}
      />
    </div>
  ))
}

type SectionProps = { bundle: Bundle; section: Section; view: View }

function ProductSection({ bundle, section, view }: SectionProps) {
  const { orders, setSection } = useDemo()
  const items = itemsOf(section, orders[bundle.id]?.[section.id])
  const Product = view === 'rows' ? BundleRow : BundleCard
  return (
    <section aria-label={section.name}>
      <SectionHeader
        title={section.name}
        summary={summaryOf(items.map(({ state }) => state))}
        className="sticky top-0 z-1"
      />
      <SortableList
        items={items}
        labelOf={labelOf}
        layout={layoutOf(view)}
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
          className="-ml-1.5 pointer-coarse:-ml-3 @3xl:hidden"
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
        // What gets the focus isn't left under the name of its section.
        className="min-h-0 flex-1 scroll-pt-12 overflow-y-auto pb-6"
      >
        <Products
          bundle={bundle}
          view={view}
        />
      </div>
    </div>
  )
}
