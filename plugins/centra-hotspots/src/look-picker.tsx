import { useEffect, useRef } from 'react'
import { type PickedItem, Picker } from 'ui/components/picker'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import { useResults } from 'ui/hooks/use-results'
import { productOf } from 'ui/lib/item-rows'
import { FACTS } from 'ui/lib/item-types'
import { limitOf } from 'ui/lib/limits'
import type { AskProxy } from 'ui/lib/proxy'
import type { LookChanges } from './editor'
import type { KeyedLook } from './look'
import { nameOfRow, type ProductRow } from './look-rows'
import type { Options } from './options'
import { fullText, isFull } from './summary'
import { useEscape } from './use-escape'
import type { OpenPoint } from './use-open-point'

export type Catalogue = Pick<
  ReturnType<typeof useCatalogue>,
  'isAnswered' | 'isLoading' | 'learn' | 'refresh' | 'supports'
>

type Props = {
  ask: AskProxy
  catalogue: Catalogue
  options: Pick<Options, 'show' | 'priceList' | 'max'>
  look: KeyedLook
  rows: ProductRow[]
  /** The point to pick for. Without it, it is the look. */
  opened?: OpenPoint
  changes: LookChanges
  onClose: () => void
}

/** Picks products for the look or for a point. What is at a point is in both. */
export function LookPicker({
  ask,
  catalogue,
  options: { show, priceList, max },
  look,
  rows: all,
  opened,
  changes,
  onClose,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // On a touch screen, the focus on a field would open the keyboard.
    const isTouch = matchMedia('(pointer: coarse)').matches
    ;(isTouch ? root : search).current?.focus()
  }, [])
  useEscape(true, onClose)

  const { index, draft } = opened ?? {}
  const point = index === undefined ? undefined : look.points[index]
  const ofPoint = point?.products ?? []
  const rows = opened
    ? ofPoint.flatMap((id) => all.find((row) => row.id === id) ?? [])
    : all
  const list = useResults({
    ask,
    type: 'product',
    isReady: catalogue.isAnswered,
    supports: catalogue.supports,
    details: { show, priceList },
    pickedType: rows.length > 0 ? 'product' : undefined,
    refreshPicked: catalogue.refresh,
  })
  const count = look.products.length

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="flex min-w-0 flex-1 outline-none"
    >
      <Picker
        searchRef={search}
        kind={{ ...FACTS.product, hasPrice: priceList !== undefined }}
        list={list}
        picked={rows.map((row): PickedItem => {
          const item = { id: row.id, label: nameOfRow(row) }
          return catalogue.isLoading && row.item === undefined
            ? { ...item, name: row.saved.name, isLoading: true }
            : { ...item, ...productOf('product', row) }
        })}
        max={opened ? undefined : max}
        full={
          opened && max !== undefined && isFull(count, max)
            ? {
                text: fullText(count, max),
                except: new Set(all.map(({ id }) => id)),
              }
            : undefined
        }
        pickedProblem={
          opened ? undefined : limitOf(count, 'product', { max })?.short
        }
        onPick={(item) => {
          catalogue.learn('product', item.id, item)
          if (!opened) changes.add(item.id)
          else if (index !== undefined) changes.addToPoint(index, item.id)
          else if (draft) changes.makePoint(draft, item.id)
        }}
        onRemove={({ id, label }) => {
          if (!opened) changes.remove(id, label)
          else if (index !== undefined && point) {
            changes.removeFromPoint(index, id, label)
            // Its point goes away with its last product, and the next one makes
            // it again.
            if (point.products.length === 1) opened.start(point)
          }
        }}
        onReorder={(ids) => {
          if (!opened) changes.reorder(ids)
          else if (index !== undefined) changes.reorderPoint(index, ids)
        }}
      />
    </div>
  )
}
