import { useState } from 'react'
import { Picker, type PickerItem } from '#components/picker'
import { oldCopiesText } from '#lib/limits'
import { toast } from '#lib/toast'
import { HARD_PRODUCTS, HUNDREDS } from './hard-cases'

const MAX = 5
const PAGE = 25

const PRODUCTS = {
  one: 'product',
  many: 'products',
  hasPicture: true,
  hasPrice: true,
}

const ALL: PickerItem[] = HUNDREDS.filter(({ mark }) => mark !== 'missing').map(
  ({ mark: _, ...product }) => ({
    ...product,
    label: [product.name, product.detail].filter(Boolean).join(', '),
  }),
)
const [FIRST] = ALL
/** One that can be picked, and one that Centra no longer has. */
const PICKED = [
  ...(FIRST ? [FIRST] : []),
  ...HARD_PRODUCTS.filter(({ mark }) => mark === 'missing').map(
    ({ id, name }) => ({ id, name, label: name, mark: 'missing' as const }),
  ),
]

/** The picker as a plugin uses it that only has products. */
export function Picking() {
  const [picked, setPicked] =
    useState<(PickerItem & { mark?: 'missing' })[]>(PICKED)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const noServer = () => toast('This page has no server to ask')

  const words = query.trim().toLowerCase()
  const found = ALL.filter(({ label }) => label.toLowerCase().includes(words))
  const search = (text: string) => {
    setQuery(text)
    setShown(PAGE)
  }
  return (
    <Picker
      kind={PRODUCTS}
      list={{
        state: 'ready',
        isSearching: false,
        isRefreshing: false,
        refresh: noServer,
        retry: noServer,
        query,
        setQuery: search,
        filters: [],
        isFiltered: words !== '',
        clear: () => search(''),
        items: found.slice(0, shown),
        total: found.length,
        next: Math.min(PAGE, found.length - shown),
        isGettingMore: false,
        showMore: () => setShown(shown + PAGE),
      }}
      picked={picked}
      max={MAX}
      pickedNotice={
        picked.length > 0
          ? {
              text: oldCopiesText(1, 'product'),
              look: 'warning',
              short: '1 to update',
              action: { label: 'Update', isBusy: false, onPress: noServer },
            }
          : undefined
      }
      onPick={(item) => setPicked([...picked, item])}
      onRemove={({ id, label }) => {
        toast(`${label} removed`, {
          action: { label: 'Undo', onClick: () => setPicked(picked) },
        })
        setPicked(picked.filter((one) => one.id !== id))
      }}
      onReorder={(ids) =>
        setPicked(
          ids.flatMap((id) => picked.find((one) => one.id === id) ?? []),
        )
      }
    />
  )
}
