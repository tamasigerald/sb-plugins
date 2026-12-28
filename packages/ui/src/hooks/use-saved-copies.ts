import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { announce } from '#lib/announce'
import { countOldCopies, keyOf, withCopies } from '#lib/catalogue'
import { type CopyName, FACTS } from '#lib/item-types'
import { NO_OLD_COPIES, UPDATED_COPIES } from '#lib/limits'
import type { Selection } from '#lib/saved-items'
import type { useCatalogue } from './use-catalogue'

type Props = {
  story: {
    /** What `useSavedContent` has, which is another one after any change. */
    content: unknown
    /** The items in it, unless it can't be read. */
    selection: Selection | undefined
    /** The same of now, when it can be changed. */
    latest: () => Required<Selection> | undefined
    /** Saves these copies and nothing else, and gives the new `content`. */
    writeCopies: (next: Required<Selection>) => unknown
  }
  /** Each language of a story can have its own items. */
  language: string
  save: CopyName[] | undefined
  catalogue: Pick<
    ReturnType<typeof useCatalogue>,
    'failure' | 'find' | 'isLoading' | 'renew' | 'source'
  >
}

const NOTHING: Selection = { items: [] }

/**
 * Whether the copies of the option `save` are older than Centra, and their
 * update. Only the editor starts it: opening the field or the modal writes
 * nothing.
 */
export const useSavedCopies = ({ story, language, save, catalogue }: Props) => {
  const { type, items } = story.selection ?? NOTHING
  const { failure, find } = catalogue
  const hasCopies =
    type !== undefined &&
    items.length > 0 &&
    FACTS[type].copies.some((name) => save?.includes(name))
  // The notice arrives once, and not again with each answer.
  const areAnswered = items.every(({ id }) => find(id) !== undefined)
  const old =
    hasCopies && areAnswered ? countOldCopies({ type, items }, save, find) : 0

  /** What the update left. Any change makes another one. */
  const [updated, setUpdated] = useState<unknown>()

  /** Of when Centra answers, and not of when the editor pressed. */
  const latest = useRef({ language, save })
  useLayoutEffect(() => {
    latest.current = { language, save }
  }, [language, save])

  /** The updates that wait for Centra, each one of a store and a language. */
  const [running, setRunning] = useState<string[]>([])
  const place = JSON.stringify([catalogue.source, language])

  /** Where the latest update failed, until something is answered again. */
  const [failedIn, setFailedIn] = useState<string>()
  if (failedIn && !failure) setFailedIn(undefined)

  const update = async () => {
    if (running.includes(place)) return
    announce('Updating…')
    setRunning((now) => [...now, place])
    const fresh = await catalogue.renew()
    setRunning((now) => now.filter((one) => one !== place))
    setFailedIn(fresh ? undefined : place)
    if (!fresh || latest.current.language !== language) return
    const now = story.latest()
    const { save } = latest.current
    if (!now || !save?.length) return
    const { type, items } = now
    // Nothing of an item that arrived meanwhile, because it wasn't asked for.
    const findFresh = (id: number) => fresh[keyOf(type, id)]
    // The proxy can remember something older than the copies.
    if (countOldCopies(now, save, findFresh) === 0) {
      const wereAsked = items.every(({ id }) => findFresh(id) !== undefined)
      if (items.length > 0 && wereAsked) announce(NO_OLD_COPIES)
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
    setUpdated(story.writeCopies(next))
    announce(UPDATED_COPIES)
  }

  return {
    /** How many are old. */
    old,
    /** Whether every item was read, or is missing. */
    areAnswered,
    /** Whether there is anything to compare. */
    hasCopies,
    /** Nobody knows yet whether some are old. */
    isChecking: hasCopies && !areAnswered && catalogue.isLoading,
    isUpdating: running.includes(place),
    /** Until something changes. */
    isUpdated: updated !== undefined && updated === story.content,
    /** What `catalogue.failure` stopped was the update. */
    hasFailed: failedIn === place,
    update,
  }
}

/**
 * Says a text to a screen reader when it arrives. What the page had when it opened
 * is read with it.
 */
export const useArrivingText = (
  text: string | undefined,
  /** Something else is there now, and the text is said after it. */
  isWaiting = false,
) => {
  const said = useRef(text)
  useEffect(() => {
    if (isWaiting) return
    if (text && text !== said.current) announce(text)
    said.current = text
  }, [text, isWaiting])
}
