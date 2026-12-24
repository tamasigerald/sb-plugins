// The modal alone, for the tests in a real browser. It saves in this page.
import type { ComponentProps } from 'react'
import { useState } from 'react'
import { Toaster } from 'ui/components/sonner'
import { Modal } from '../src/modal'
import type { BundleOrder } from '../src/saved-orders'
import { useOrders } from '../src/use-orders'

export type StoryProps = Pick<
  ComponentProps<typeof Modal>,
  'ask' | 'priceList'
> & {
  saved: BundleOrder[]
}

export function Story({ ask, priceList, saved }: StoryProps) {
  const [content, setContent] = useState<unknown>({ format: 1, bundles: saved })
  const { saved: orders, changes } = useOrders(content, async (next) =>
    setContent(next),
  )
  return (
    <>
      <Modal
        ask={ask}
        orders={typeof orders === 'object' ? orders.bundles : []}
        changes={changes}
        show={[]}
        priceList={priceList}
        isQa
        version="0.1.0"
        onClose={() => {}}
      />
      <Toaster position="bottom-right" />
    </>
  )
}
