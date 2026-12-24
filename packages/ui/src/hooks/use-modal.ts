import { useEffect, useInsertionEffect, useRef } from 'react'
import {
  holdFieldHeight,
  leaveFieldHeight,
  leavePlace,
  previousPage,
} from '#lib/previous-page'
import { showTheme } from '#lib/theme'

/** After this, the editor may already be writing in another field. */
const LATEST_FOCUS = 3000

type Options = {
  /** From the SDK's `data`. */
  isModalOpen: boolean
  /** From the SDK's `actions`. */
  setModalOpen: (isOpen: boolean) => unknown
}

/**
 * The field and the modal of a plugin that asks for `enablePortalModal`. Call it
 * once, where the plugin starts.
 *
 * `field` is for what opens the modal: it has the focus when the modal closes.
 * Safari doesn't let a page that nobody has touched take the focus, and the page
 * is a new one, so there the focus stays in Storyblok.
 */
export const useModal = <Field extends HTMLElement = HTMLButtonElement>({
  isModalOpen,
  setModalOpen,
}: Options) => {
  // Before any layout effect: one that measures the new page would give it the
  // colours of the old theme, and its controls would then fade to the right ones.
  useInsertionEffect(() => {
    showTheme(isModalOpen ? 'modal' : 'field')
    holdFieldHeight(isModalOpen)
  }, [isModalOpen])

  const field = useRef<Field>(null)
  const isClosing = useRef<boolean>(undefined)
  const isOpening = useRef(false)
  useEffect(() => {
    if (isClosing.current === undefined) {
      const before = previousPage()
      isClosing.current = before?.place === 'modal' && before.age < LATEST_FOCUS
    }
    if (isClosing.current && !isModalOpen) field.current?.focus()
    isClosing.current = isModalOpen
    isOpening.current = false

    const leaveThis = () => {
      if (isModalOpen) leavePlace('modal')
      else leavePlace(isOpening.current ? 'opening' : 'field')
    }
    leaveThis()
    window.addEventListener('pagehide', leaveThis)
    return () => window.removeEventListener('pagehide', leaveThis)
  }, [isModalOpen])

  return {
    field,
    openModal: () => {
      isOpening.current = true
      leavePlace('opening')
      leaveFieldHeight()
      setModalOpen(true)
    },
    closeModal: () => {
      leavePlace('modal')
      setModalOpen(false)
    },
  }
}
