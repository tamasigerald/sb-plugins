import type { KeyboardEvent, Ref } from 'react'
import { Button } from 'ui/components/button'
import { MissingMark, MissingReason, NotSoldIn } from 'ui/components/marks'
import { EmptyState } from 'ui/components/states'
import { ArrowLeftIcon } from 'ui/lib/icons'
import type { Row } from './use-bundle-list'

type Props = {
  row: Row
  titleRef: Ref<HTMLHeadingElement>
  onBack: () => void
  /** Shift and Tab on the title: the way back to the bundle's row. */
  onLeave: (event: KeyboardEvent) => void
  onRemoveOrder: () => void
}

/** The open bundle. Its products are for #11. */
export function BundlePane({
  row: { name, bundle },
  titleRef,
  onBack,
  onLeave,
  onRemoveOrder,
}: Props) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-14 shrink-0 items-center gap-x-3 border-b px-4 py-2.5 @3xl:px-6">
        <Button
          size="icon"
          variant="ghost"
          aria-label="All bundles"
          className="-ml-1.5 @3xl:hidden"
          onClick={onBack}
        >
          <ArrowLeftIcon />
        </Button>
        <div className="min-w-0 flex-1">
          <h2
            ref={titleRef}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Tab' && event.shiftKey) onLeave(event)
            }}
            className="w-fit wrap-anywhere rounded-sm font-medium text-base focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            {name}
          </h2>
          <NotSoldIn
            markets={(bundle?.hiddenInMarkets ?? []).map(({ name }) => name)}
          />
        </div>
        {!bundle && <MissingMark />}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!bundle && (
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
        {bundle?.bundleType === 'fixed' && (
          <EmptyState title="Nothing to order">
            Each section of this bundle has one product, so shoppers have
            nothing to choose.
          </EmptyState>
        )}
      </div>
    </div>
  )
}
