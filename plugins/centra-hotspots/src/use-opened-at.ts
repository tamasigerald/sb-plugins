import { useEffect, useState } from 'react'
import { leave, leftByPrevious, previousPage } from 'ui/lib/previous-page'

const PREVIOUS = 'opened-at'

/**
 * Storyblok changes the page in much less. After this, it can be the browser that
 * was refreshed with the modal open, maybe to see a file that was replaced.
 */
const LONGEST_CHANGE = 3000

const isPast = (value: unknown): value is number =>
  Number.isSafeInteger(value) &&
  Number(value) > 0 &&
  Number(value) <= Date.now()

/**
 * When the editor opened the field, in milliseconds. The modal, and the field
 * after it, take the time of the page that they have just replaced, so the image
 * isn't asked for again.
 * Call it where the plugin starts, before `useModal` says which page this is.
 */
export const useOpenedAt = () => {
  const [openedAt] = useState(() => {
    const before = previousPage()
    const left =
      before && before.age < LONGEST_CHANGE
        ? leftByPrevious(PREVIOUS)
        : undefined
    return isPast(left) ? left : Date.now()
  })
  useEffect(() => leave(PREVIOUS, openedAt), [openedAt])
  return openedAt
}
