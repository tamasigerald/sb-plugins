import { useEffect, useEffectEvent } from 'react'

/**
 * What is open over the modal closes before it. It listens in the body, which is
 * after everything that takes its own Escape, such as a drag, and before the
 * modal and Storyblok's SDK, which listen in the document.
 */
export const useEscape = (isOpen: boolean, onEscape: () => void) => {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    onEscape()
  })
  useEffect(() => {
    if (!isOpen) return
    const listener = (event: KeyboardEvent) => onKey(event)
    document.body.addEventListener('keydown', listener)
    return () => document.body.removeEventListener('keydown', listener)
  }, [isOpen])
}
