import { useRef, useState } from 'react'
import { QaMark } from 'ui/components/marks'
import { ModalFrame } from 'ui/components/modal-frame'
import { type PickedItem, Picker, type PickerKind } from 'ui/components/picker'
import { EmptyState } from 'ui/components/states'
import { VersionLine } from 'ui/components/version-line'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import { useResults } from 'ui/hooks/use-results'
import { labelOf, productOf, type Row } from 'ui/lib/item-rows'
import { FACTS, type ItemType, isType } from 'ui/lib/item-types'
import type { Limit } from 'ui/lib/limits'
import type { NewVersion } from 'ui/lib/new-version'
import type { AskProxy } from 'ui/lib/proxy'
import type { Options } from './options'
import { type useCopies, useCopiesNotice } from './use-copies'

type Catalogue = Pick<
  ReturnType<typeof useCatalogue>,
  'isAnswered' | 'isLoading' | 'learn' | 'offered' | 'refresh' | 'supports'
> &
  Parameters<typeof useCopiesNotice>[0]['catalogue']

type ItemsProps = {
  ask: AskProxy
  catalogue: Catalogue
  /** Of the option `save`. */
  copies: ReturnType<typeof useCopies>
  options: Pick<Options, 'show' | 'priceList' | 'max'>
  /** What is picked, of this type. Nothing, before one was ever picked. */
  type?: ItemType
  rows: Row[]
  limit?: Limit
  onAdd: (type: ItemType, id: number) => void
  onRemove: (id: number, name: string) => void
  onReorder: (ids: number[]) => void
  onChangeType: (type: ItemType) => void
}

type Props = Omit<ItemsProps, 'ask'> & {
  /** None when there is a problem. */
  ask?: AskProxy
  /** What only an option or the saved data can correct. */
  problem?: string
  isQa: boolean
  version: string
  newVersion?: NewVersion
  onClose: () => void
}

export function Modal({
  ask,
  problem,
  isQa,
  version,
  newVersion,
  onClose,
  ...props
}: Props) {
  const search = useRef<HTMLInputElement>(null)
  const [only, ...others] = props.catalogue.offered
  const many = only && others.length === 0 ? FACTS[only].many : 'items'
  return (
    <ModalFrame
      title={`Pick ${many}`}
      mark={isQa && <QaMark />}
      initialFocus={search}
      onClose={onClose}
      footer={
        <VersionLine
          version={version}
          newVersion={newVersion}
        />
      }
    >
      {ask && !problem ? (
        <Items
          ask={ask}
          searchRef={search}
          {...props}
        />
      ) : (
        <EmptyState
          title={`The ${many} can’t be shown`}
          className="flex-1"
        >
          {problem}
        </EmptyState>
      )}
    </ModalFrame>
  )
}

/**
 * The type whose items are listed: the one of what is picked. Before that, it is
 * the one that the editor opened, which the story doesn't have.
 */
const useOpenType = (
  offered: ItemType[],
  picked: ItemType | undefined,
  hasItems: boolean,
) => {
  const [opened, setOpened] = useState<ItemType>()
  const isOffered = picked !== undefined && offered.includes(picked)
  const isPicked = hasItems && isOffered
  // Or it would be open again by itself after the last item is removed.
  if (isPicked && opened) setOpened(undefined)
  const [type = 'product'] = [
    ...(isPicked ? [picked] : []),
    ...(opened && offered.includes(opened) ? [opened] : []),
    ...(isOffered ? [picked] : []),
    ...offered,
  ]
  return { type, open: setOpened }
}

function Items({
  ask,
  catalogue,
  copies,
  options: { show, priceList, max },
  type: pickedType,
  rows,
  limit,
  searchRef,
  onAdd,
  onRemove,
  onReorder,
  onChangeType,
}: ItemsProps & { searchRef: React.Ref<HTMLInputElement> }) {
  const { offered } = catalogue
  const { type, open } = useOpenType(offered, pickedType, rows.length > 0)
  const list = useResults({
    ask,
    type,
    isReady: catalogue.isAnswered,
    supports: catalogue.supports,
    details: { show, priceList },
    pickedType: rows.length > 0 ? pickedType : undefined,
    refreshPicked: catalogue.refresh,
  })

  const notice = useCopiesNotice({ copies, catalogue, type: pickedType })

  const kindOf = (type: ItemType): PickerKind => ({
    ...FACTS[type],
    hasPrice: type === 'product' && priceList !== undefined,
  })
  const kind = kindOf(type)
  const picked = rows.map((row): PickedItem => {
    const item = { id: row.id, label: labelOf(pickedType ?? type, row) }
    return catalogue.isLoading && row.item === undefined
      ? { ...item, name: row.saved.name, isLoading: true }
      : { ...item, ...productOf(pickedType ?? type, row) }
  })

  return (
    <Picker
      searchRef={searchRef}
      kind={kind}
      pickedKind={
        rows.length === 0 || pickedType === undefined || pickedType === type
          ? kind
          : kindOf(pickedType)
      }
      types={
        offered.length > 1
          ? {
              items: offered.map((one) => {
                const { many } = FACTS[one]
                return {
                  value: one,
                  label: many.charAt(0).toUpperCase() + many.slice(1),
                }
              }),
              value: type,
              onValueChange: (next) => {
                if (!isType(next)) return
                open(next)
                // What isn't of the open type is only replaced by picking.
                if (pickedType === type) onChangeType(next)
              },
            }
          : undefined
      }
      list={list}
      picked={picked}
      max={max}
      pickedProblem={limit?.short}
      pickedNotice={notice}
      onPick={(item) => {
        catalogue.learn(type, item.id, item)
        onAdd(type, item.id)
      }}
      onRemove={({ id, label }) => onRemove(id, label)}
      onReorder={onReorder}
    />
  )
}
