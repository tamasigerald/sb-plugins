import { useEffect, useState } from 'react'
import { leave, leftByPrevious } from 'ui/lib/previous-page'

const PREVIOUS = 'opened-at'

const isPast = (value: unknown): value is number =>
  Number.isSafeInteger(value) &&
  Number(value) > 0 &&
  Number(value) <= Date.now()

/**
 * When the editor opened the field, in milliseconds. The modal, and the field
 * after it, take the time of the page before, so the image isn't loaded again.
 * Call it where the plugin starts, before `useModal` says which page this is.
 */
export const useOpenedAt = () => {
  const [openedAt] = useState(() => {
    const left = leftByPrevious(PREVIOUS)
    return isPast(left) ? left : Date.now()
  })
  useEffect(() => leave(PREVIOUS, openedAt), [openedAt])
  return openedAt
}
