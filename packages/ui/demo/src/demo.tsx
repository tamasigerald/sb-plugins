import { useEffect, useRef, useState } from 'react'
import { Toaster } from '#components/sonner'
import { announce } from '#lib/announce'
import type { NewVersion } from '#lib/new-version'
import { useEditorTheme } from '#lib/theme'
import { ComponentsPage } from './components-page'
import { DemoTools } from './controls'
import { DemoContext } from './demo-context'
import { Field } from './field'
import { Modal } from './modal'
import type { States } from './states'
import { useOrders } from './use-orders'

const EVERYTHING_WORKS: States = {
  field: 'ready',
  list: 'ready',
  bundle: 'ready',
  qa: false,
}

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
  useEditorTheme(isModalOpen)
  const { reset, ...orders } = useOrders()
  const [states, setStates] = useState(EVERYTHING_WORKS)
  const [modal, setModal] = useState<'bundles' | 'components'>(
    location.hash === '#components' ? 'components' : 'bundles',
  )
  const field = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(isModalOpen)

  useEffect(() => {
    if (wasOpen.current && !isModalOpen) field.current?.focus()
    wasOpen.current = isModalOpen
  }, [isModalOpen])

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
          setModalOpen(true)
        },
        closeModal: () => setModalOpen(false),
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
