import { useEffect, useRef, useState } from 'react'
import { Toaster } from '#components/sonner'
import { useEditorTheme } from '#lib/theme'
import { announce, LIVE_REGION } from './announce'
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
  isModalOpen: boolean
  setModalOpen: (isOpen: boolean) => void
}

/** `centra-bundles` as #8 chose it, with invented products. It saves nothing. */
export function Demo({ isModalOpen, setModalOpen }: Props) {
  useEditorTheme(isModalOpen)
  const { reset, ...orders } = useOrders()
  const [states, setStates] = useState(EVERYTHING_WORKS)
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
        openModal: () => setModalOpen(true),
        closeModal: () => setModalOpen(false),
      }}
    >
      {isModalOpen ? (
        <Modal />
      ) : (
        <div className="grid gap-6 p-1">
          <Field ref={field} />
          <DemoTools />
        </div>
      )}
      <p
        id={LIVE_REGION}
        aria-live="polite"
        className="sr-only"
      />
      <Toaster position="bottom-right" />
    </DemoContext>
  )
}
