import { useEffect, useState } from 'react'
import { Toaster } from '#components/sonner'
import { useModal } from '#hooks/use-modal'
import { announce } from '#lib/announce'
import type { NewVersion } from '#lib/new-version'
import { leave, leftByPrevious } from '#lib/previous-page'
import { ComponentsPage } from './components-page'
import { DemoTools } from './controls'
import { DemoContext } from './demo-context'
import { Field } from './field'
import { Modal } from './modal'
import { readStates, type States } from './states'
import { useOrders } from './use-orders'

const EVERYTHING_WORKS: States = {
  field: 'ready',
  list: 'ready',
  bundle: 'ready',
  qa: false,
}

const PREVIOUS_STATES = 'demo-states'
const PREVIOUS_MODAL = 'demo-modal'

const isOfComponents = () =>
  location.hash === '#components' ||
  leftByPrevious(PREVIOUS_MODAL) === 'components'

type Props = {
  version: string
  newVersion?: NewVersion
  isModalOpen: boolean
  setModalOpen: (isOpen: boolean) => void
}

/** `centra-bundles` as #8 chose it, with invented products. It saves nothing. */
export function Demo({
  version,
  newVersion,
  isModalOpen,
  setModalOpen,
}: Props) {
  const { field, openModal, closeModal } = useModal({
    isModalOpen,
    setModalOpen,
  })
  const { reset, ...orders } = useOrders()
  const [states, setStates] = useState(
    () => readStates(leftByPrevious(PREVIOUS_STATES)) ?? EVERYTHING_WORKS,
  )
  useEffect(() => leave(PREVIOUS_STATES, states), [states])
  const [modal, setModal] = useState<'bundles' | 'components'>(() =>
    isOfComponents() ? 'components' : 'bundles',
  )

  const changeStates = (changes: Partial<States>) => {
    const isEmpty = states.field === 'empty'
    const willBeEmpty = (changes.field ?? states.field) === 'empty'
    if (isEmpty !== willBeEmpty) reset(willBeEmpty)
    setStates({ ...states, ...changes })
  }

  const Open = modal === 'components' ? ComponentsPage : Modal
  return (
    <DemoContext
      value={{
        ...orders,
        states,
        changeStates,
        retry: () => {
          setStates({ ...EVERYTHING_WORKS, qa: states.qa })
          announce('It works again')
        },
        version,
        newVersion,
        openModal: (which = 'bundles') => {
          setModal(which)
          leave(PREVIOUS_MODAL, which)
          openModal()
        },
        closeModal,
      }}
    >
      {isModalOpen ? (
        <Open />
      ) : (
        <div className="grid gap-6 p-1">
          <Field ref={field} />
          <DemoTools />
        </div>
      )}
      <Toaster position="bottom-right" />
    </DemoContext>
  )
}
