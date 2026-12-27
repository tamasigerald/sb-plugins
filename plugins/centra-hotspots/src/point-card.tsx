import { type Ref, useId, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Badge } from 'ui/components/badge'
import { Button } from 'ui/components/button'
import { CheckRow } from 'ui/components/check-row'
import {
  type Outside,
  SortableHandle,
  SortableList,
} from 'ui/components/sortable-list'
import { PlusIcon, Trash2Icon, XIcon } from 'ui/lib/icons'
import { countText } from 'ui/lib/item-types'
import { cn } from 'ui/lib/utils'
import { nameOfRow, type ProductRow, placedText } from './look-rows'
import { ProductLine } from './product-line'

type Props = {
  titleRef?: Ref<HTMLHeadingElement>
  /** Counted from 1. */
  number: number
  /** The products of the look, in its order. */
  rows: ProductRow[]
  /** The IDs of the ones of this point, in their own order. */
  products: number[]
  isLoading: boolean
  hasPrice: boolean
  /** Over the lower part of the image, where the notices are too. */
  isSheet: boolean
  /** Why no other product can be added to the look. */
  fullText?: string
  /** Where a product can also be dropped: the image. */
  outside?: Outside
  onAdd: (id: number) => void
  onAddFromCentra: () => void
  onRemove: (id: number, name: string) => void
  onReorder: (ids: number[]) => void
  onDelete: () => void
  onClose: () => void
}

/** What is at a point. Before its first product, it asks for it. */
export function PointCard({
  titleRef,
  number,
  rows,
  products,
  isLoading,
  hasPrice,
  isSheet,
  fullText,
  outside,
  onAdd,
  onAddFromCentra,
  onRemove,
  onReorder,
  onDelete,
  onClose,
}: Props) {
  const titleId = useId()
  const fullId = useId()
  const scroller = useRef<HTMLDivElement>(null)
  const others = useRef<HTMLDivElement>(null)
  /** Whether Space is what ticks a product, and not a press. */
  const isSpace = useRef(false)
  const isNew = products.length === 0
  const here = products.flatMap((id) => rows.find((row) => row.id === id) ?? [])
  const elsewhere = rows.filter(({ id }) => !products.includes(id))
  /** What an editor usually looks for is what has no place yet. */
  const choices = [
    ...elsewhere.filter((row) => row.in.length === 0),
    ...elsewhere.filter((row) => row.in.length > 0),
  ]

  const add = (id: number, isKey: boolean) => {
    isSpace.current = false
    const index = choices.findIndex((row) => row.id === id)
    flushSync(() => onAdd(id))
    // Its row goes away, and the focus would go with it. At the limit there is
    // no button after the last one.
    const next = others.current
      ?.querySelectorAll<HTMLElement>('[data-choice], button:enabled')
      .item(index)
    // After a press, the editor looks at what was added, and not at the focus.
    ;(next ?? document.getElementById(titleId))?.focus({
      preventScroll: !isKey,
    })
    // The first product goes to the top, from wherever it was pressed.
    if (isNew && !isKey && scroller.current) scroller.current.scrollTop = 0
  }

  return (
    <section
      aria-labelledby={titleId}
      data-slot="point-card"
      className="@container flex min-h-0 flex-col"
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pr-1 pl-3 pointer-coarse:h-14 pointer-coarse:pl-4">
        <span
          aria-hidden
          className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-primary font-medium text-primary-ink text-xs tabular-nums"
        >
          {number}
        </span>
        <h3
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className="rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        >
          {isNew ? 'What is here?' : `Point ${number}`}
        </h3>
        {!isNew && (
          <span className="truncate text-muted-foreground text-xs tabular-nums">
            {countText(products.length, 'product')}
          </span>
        )}
        <span className="ml-auto flex">
          <Button
            size="icon"
            variant="ghost"
            aria-label={isNew ? 'Discard this point' : `Remove point ${number}`}
            className="text-muted-foreground"
            onClick={onDelete}
          >
            <Trash2Icon />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Close"
            className="text-muted-foreground"
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </span>
      </div>
      <div
        ref={scroller}
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overscroll-contain',
          // Nor does the focus stop under a notice, with all of its row, which is
          // higher than its box. Where there is little height, it stays in view.
          isSheet &&
            'scroll-pb-[min(--spacing(16),100%-(--spacing(16)))] [&_[data-choice]]:scroll-mb-10',
        )}
      >
        {here.length > 0 && (
          <SortableList
            aria-label={`Products of point ${number}`}
            items={here}
            labelOf={nameOfRow}
            onReorder={onReorder}
            outside={outside}
          >
            {(row) => {
              const name = nameOfRow(row)
              return (
                <>
                  <SortableHandle className="pointer-coarse:[&>svg]:-translate-x-1.5" />
                  <ProductLine
                    row={row}
                    isLoading={isLoading}
                    hasPrice={hasPrice}
                    hasReason={false}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Take ${name} out of point ${number}`}
                    className="-mr-1.5 text-muted-foreground pointer-coarse:-mr-2.5"
                    onClick={() => onRemove(row.id, name)}
                  >
                    <XIcon />
                  </Button>
                </>
              )
            }}
          </SortableList>
        )}
        {!isNew && choices.length > 0 && (
          // At the bottom until its products are seen, which says that there are more.
          // One pixel lower, because what is under the card has its own line.
          <h4 className="sticky -bottom-px z-1 -mt-px short:static flex h-8 items-center border-y bg-accent px-4 font-medium text-muted-foreground text-xs">
            Add to this point
          </h4>
        )}
        <div ref={others}>
          {choices.length > 0 && (
            <ul
              aria-label={isNew ? 'Products' : 'Add to this point'}
              className="pt-1"
            >
              {choices.map((row) => (
                <li
                  key={row.id}
                  className="px-1"
                >
                  <CheckRow
                    data-choice={row.id}
                    checked={false}
                    onCheckedChange={() => add(row.id, isSpace.current)}
                    onKeyDown={(event) => {
                      isSpace.current = event.key === ' '
                      if (event.key !== 'Enter') return
                      // The focus goes to a button after the last one, which
                      // the same key would press.
                      event.preventDefault()
                      if (!event.repeat) add(row.id, true)
                    }}
                  >
                    <ProductLine
                      row={row}
                      isLoading={isLoading}
                      hasPrice={hasPrice}
                      hasReason={false}
                      under={
                        row.in.length === 0 ? (
                          <Badge className="mt-1.5">Unplaced</Badge>
                        ) : (
                          <span className="mt-1 block text-muted-foreground text-xs">
                            {placedText(row.in)}
                          </span>
                        )
                      }
                    />
                  </CheckRow>
                </li>
              ))}
            </ul>
          )}
          {rows.length === 0 && (
            <p className="px-4 pt-3 text-pretty text-muted-foreground">
              The look has no products yet. The one that you pick is also added
              to it.
            </p>
          )}
          {/* A notice covers the end of a sheet, so the button can be scrolled over
              it. The room is always there, so that nothing moves. */}
          <div className={cn('p-3', isSheet && 'pb-18 pointer-coarse:pb-16')}>
            <Button
              variant="outline"
              className="w-full"
              disabled={fullText !== undefined}
              aria-describedby={fullText ? fullId : undefined}
              onClick={onAddFromCentra}
              onKeyDown={(event) => {
                // Still held since the last product was ticked.
                if (event.key === 'Enter' && event.repeat)
                  event.preventDefault()
              }}
            >
              <PlusIcon aria-hidden />
              Add from Centra
            </Button>
            {fullText && (
              <p
                id={fullId}
                className="mt-2 text-pretty text-center text-muted-foreground text-xs tabular-nums"
              >
                {fullText}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
