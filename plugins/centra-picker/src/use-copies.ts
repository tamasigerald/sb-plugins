import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import { announce } from 'ui/lib/announce'
import { countOldCopies, keyOf, withCopies } from 'ui/lib/catalogue'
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
    'find' | 'renew' | 'isRenewing'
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
    announce('Updating…')
    const fresh = await catalogue.renew()
    if (!fresh || latest.current.language !== language) return
    const now = story.latest()
    const { save } = latest.current
    if (!now || !save?.length) return
    const { type, items } = now
    // Nothing of an item that arrived meanwhile, because it wasn't asked for.
    const findFresh = (id: number) => fresh[keyOf(type, id)]
    // The proxy can remember something older than the copies.
    if (countOldCopies(now, save, findFresh) === 0) {
      const areCompared = items.every(({ id }) => findFresh(id))
      if (items.length > 0 && areCompared) {
        announce('The saved data is up to date')
      }
      return
    }
    const next = {
      type,
      items: items.flatMap((item) =>
        findFresh(item.id) === undefined
          ? item
          : withCopies({ type, items: [item] }, save, findFresh),
      ),
    }
    story.writeCopies(next)
    setUpdated(next)
    announce(UPDATED_COPIES)
  }

  return {
    areOld: oldText !== undefined,
    text: oldText ?? (updated === saved ? UPDATED_COPIES : undefined),
    isUpdating: catalogue.isRenewing,
    update,
  }
}
