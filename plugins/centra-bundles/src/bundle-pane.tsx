import type { KeyboardEvent, RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { Section } from 'sb-centra-client'
import { Button } from 'ui/components/button'
import { MissingMark, MissingReason, NotSoldIn } from 'ui/components/marks'
import { Placeholder } from 'ui/components/placeholder'
import { SectionHeader } from 'ui/components/section-header'
import { SortableList } from 'ui/components/sortable-list'
import { EmptyState, ErrorState } from 'ui/components/states'
import { ToggleGroup, ToggleGroupItem } from 'ui/components/toggle-group'
import { ArrowLeftIcon, LayoutGridIcon, Rows3Icon } from 'ui/lib/icons'
import { GRID } from 'ui/lib/sortable'
import { cn } from 'ui/lib/utils'
import { itemsOf, labelOf, summaryOf } from './bundle-items'
import { BundleCard, BundleRow } from './products'
import { PROXY_PROBLEMS } from './proxy'
import type { BundleOrder } from './saved-orders'
import type { OpenBundle } from './use-bundle'
import type { Row } from './use-bundle-list'
import type { OrderChanges } from './use-orders'

export type View = 'rows' | 'pictures'

const layoutOf = (view: View) => (view === 'rows' ? 'rows' : 'grid')

/** Enough products to fill most screens while they load. */
const LOADING = 16

type LoadingProps = { order?: BundleOrder; view: View; hasPrice: boolean }

/**
 * Only an order says how many sections the bundle has before it is there.
 * Without one, the products take the place of a single section.
 */
function LoadingSections({ order, view, hasPrice }: LoadingProps) {
  const counts = order?.sections.map(({ products }) => products.length) ?? []
  return (counts.length > 0 ? counts : [LOADING]).map((count, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: they never move.
    <div key={index}>
      <SectionHeader />
      <Placeholder
        label="Getting the products…"
        count={Math.min(count, LOADING)}
        layout={layoutOf(view)}
        hasPrice={hasPrice}
      />
    </div>
  ))
}

type ProductsProps = {
  /** Centra gives the sections no name, so they have a number. */
  title: string
  section: Section
  order?: BundleOrder
  view: View
  show: string[]
  onOrder: (products: number[]) => void
  onRemove: (product: number) => void
}

function ProductSection({
  title,
  section,
  order,
  view,
  show,
  onOrder,
  onRemove,
}: ProductsProps) {
  const items = itemsOf(section, order)
  const Product = view === 'rows' ? BundleRow : BundleCard
  return (
    <section aria-label={title}>
      <SectionHeader
        title={title}
        summary={summaryOf(items)}
        className="sticky top-0 z-1"
      />
      {items.length > 0 && (
        <SortableList
          // Another view is there at once: nothing slides to its new place.
          key={view}
          items={items}
          labelOf={labelOf}
          layout={layoutOf(view)}
          onReorder={onOrder}
          className={view === 'pictures' ? GRID : undefined}
        >
          {(item) => (
            <Product
              item={item}
              show={show}
              onRemove={() => onRemove(item.id)}
            />
          )}
        </SortableList>
      )}
    </section>
  )
}

type Props = {
  row: Row
  order?: BundleOrder
  open: OpenBundle
  changes: OrderChanges
  view: View
  onView: (view: View) => void
  /** What the option `show` adds to each product. */
  show: string[]
  hasPrice: boolean
  titleRef: RefObject<HTMLHeadingElement | null>
  onBack: () => void
  /** Shift and Tab on the title: the way back to the bundle's row. */
  onLeave: (event: KeyboardEvent) => void
  onRemoveOrder: () => void
}

/** The open bundle, whose products are ordered section by section. */
export function BundlePane({
  row: { id, name, bundle: listed },
  order,
  open,
  changes,
  view,
  onView,
  show,
  hasPrice,
  titleRef,
  onBack,
  onLeave,
  onRemoveOrder,
}: Props) {
  const isFlexible = listed?.bundleType === 'flexible'
  const { bundle, problem } = open
  const isLoading = isFlexible && !bundle && !problem

  /** What was pressed goes away or can't be pressed again, and loses the focus. */
  const andFocusTitle = (change: () => void) => () => {
    flushSync(change)
    titleRef.current?.focus()
  }
  const removeProduct = (section: number, product: number) => {
    flushSync(() => changes.removeProduct(id, section, product))
    // The list gives it to the next product, unless there is none.
    if (document.activeElement === document.body) titleRef.current?.focus()
  }

  const products = () => {
    if (bundle) {
      if (bundle.sections.every((one) => itemsOf(one, order).length === 0)) {
        return (
          <EmptyState
            title="This bundle has no products yet"
            action={
              <Button
                variant="outline"
                onClick={andFocusTitle(open.startAgain)}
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
      return bundle.sections.map((section, index) => (
        <ProductSection
          key={section.id}
          title={`Section ${index + 1}`}
          section={section}
          order={order}
          view={view}
          show={show}
          onOrder={(ids) => changes.orderSection(bundle, section.id, ids)}
          onRemove={(product) => removeProduct(section.id, product)}
        />
      ))
    }
    if (problem) {
      return (
        <ErrorState
          title="The bundle can’t be loaded"
          onRetry={andFocusTitle(open.startAgain)}
        >
          {PROXY_PROBLEMS[problem]} {problem === 'gone' && <MissingReason />}{' '}
          {order && 'The order you saved is safe.'}
        </ErrorState>
      )
    }
    return (
      <LoadingSections
        order={order}
        view={view}
        hasPrice={hasPrice}
      />
    )
  }

  return (
    <div className="flex h-full flex-col short:overflow-y-auto short:scroll-pt-12">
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
        <div className="min-w-32 flex-1 @sm:min-w-48 @lg:@max-3xl:min-w-32">
          <h2
            ref={titleRef}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Tab' && event.shiftKey) onLeave(event)
            }}
            className="w-fit wrap-anywhere rounded-sm font-medium text-base focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-0"
          >
            {name}
          </h2>
          <NotSoldIn
            markets={(listed?.hiddenInMarkets ?? []).map(({ name }) => name)}
          />
        </div>
        {!listed && <MissingMark />}
        {isFlexible && (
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
        )}
        {/* A fixed bundle has an order only when it was flexible before. */}
        {(isFlexible || (listed && order)) && (
          <Button
            variant="outline"
            disabled={!order || (isFlexible && !bundle)}
            onClick={andFocusTitle(() => changes.resetOrder(id))}
          >
            {/* From 320 to 399 px the whole text doesn't fit next to the views.
                Below, they fill their line, and it has one of its own. */}
            <span className="relative">
              Reset{' '}
              <span className={cn(isFlexible && '@xs:@max-[25rem]:sr-only')}>
                to Centra’s order
              </span>
            </span>
          </Button>
        )}
      </div>
      <div
        aria-busy={isLoading}
        // What gets the focus isn't left under the name of its section.
        className={cn(
          'min-h-0 flex-1 scroll-pt-12 short:flex-none',
          isLoading
            ? 'overflow-hidden'
            : 'overflow-y-auto pb-6 short:overflow-visible',
        )}
      >
        {!listed && (
          <EmptyState
            title="Centra doesn’t return this bundle"
            action={
              <Button
                variant="outline"
                onClick={onRemoveOrder}
              >
                Remove order
              </Button>
            }
          >
            <MissingReason /> Its order is kept until you remove it.
          </EmptyState>
        )}
        {listed?.bundleType === 'fixed' && (
          <EmptyState title="Nothing to order">
            Each section of this bundle has one product, so shoppers have
            nothing to choose.
          </EmptyState>
        )}
        {isFlexible && products()}
      </div>
    </div>
  )
}
