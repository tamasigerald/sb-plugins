import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import { announce } from 'ui/lib/announce'
import { countOldCopies } from 'ui/lib/catalogue'
import type { CopyName } from 'ui/lib/item-types'
import { oldCopiesText, UPDATED_COPIES } from 'ui/lib/limits'
import type { useSelection } from './use-selection'

type Props = {
  story: Pick<
    ReturnType<typeof useSelection>,
    'saved' | 'latest' | 'writeCopies'
  >
  /** Each language of a story can have its own selection. */
  language: string
  save: CopyName[] | undefined
  catalogue: Pick<
    ReturnType<typeof useCatalogue>,
    'find' | 'findNow' | 'renew' | 'isRenewing'
  >
  /** The field has an error to say instead, or the modal is there. */
  isHidden: boolean
}

/**
 * Whether the copies of the option `save` are older than Centra, and their
 * update. Only the editor starts it: opening the field writes nothing.
 */
export const useCopies = ({
  story,
  language,
  save,
  catalogue,
  isHidden,
}: Props) => {
  const { saved } = story
  const { find } = catalogue

  let oldText: string | undefined
  if (typeof saved === 'object' && saved.type && !isHidden) {
    const { type, items } = saved
    // It arrives once, and not again with each answer.
    const areAnswered = items.every(({ id }) => find(id) !== undefined)
    const count = areAnswered ? countOldCopies({ type, items }, save, find) : 0
    const missing = items.filter(({ id }) => find(id) === null).length
    if (count > 0) oldText = oldCopiesText(count, type, missing)
  }
  // What the field had when it opened is read with it. This is for what arrives.
  const saidText = useRef(oldText)
  useEffect(() => {
    if (oldText && oldText !== saidText.current) announce(oldText)
    saidText.current = oldText
  }, [oldText])

  /** What the update left. Any change makes another one. */
  const [updated, setUpdated] = useState<typeof saved>()

  /** Of when Centra answers, and not of when the editor pressed. */
  const latest = useRef({ language, save })
  useLayoutEffect(() => {
    latest.current = { language, save }
  }, [language, save])

  const update = async () => {
    if (catalogue.isRenewing) return
    announce('Updating…')
    const isFresh = await catalogue.renew()
    if (!isFresh || latest.current.language !== language) return
    const now = story.latest()
    if (!now) return
    const count = countOldCopies(now, latest.current.save, (id) =>
      catalogue.findNow(now.type, id),
    )
    // The proxy can remember something older than the copies.
    if (count === 0) {
      announce('The saved data is up to date')
      return
    }
    setUpdated(story.writeCopies())
    announce(UPDATED_COPIES)
  }

  return {
    areOld: oldText !== undefined,
    text: oldText ?? (updated === saved ? UPDATED_COPIES : undefined),
    isUpdating: catalogue.isRenewing,
    update,
  }
}
