import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PickerNotice } from 'ui/components/picker'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import { announce } from 'ui/lib/announce'
import { countOldCopies, keyOf, withCopies } from 'ui/lib/catalogue'
import { type CopyName, FACTS, type ItemType } from 'ui/lib/item-types'
import {
  NO_OLD_COPIES,
  oldCopiesText,
  openToUpdateText,
  UPDATED_COPIES,
} from 'ui/lib/limits'
import { canTryAgain, STOPPED } from 'ui/lib/proxy'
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
    'find' | 'isLoading' | 'renew' | 'source'
  >
  /** Where the copies are updated. The field only says that some are old. */
  isInModal: boolean
  /** There is an error to say instead. */
  isHidden: boolean
}

/**
 * Whether the copies of the option `save` are older than Centra, and their
 * update. Only the editor starts it: opening the field or the modal writes
 * nothing.
 */
export const useCopies = ({
  story,
  language,
  save,
  catalogue,
  isInModal,
  isHidden,
}: Props) => {
  const { saved } = story
  const { find } = catalogue

  const { type, items } =
    typeof saved === 'object' ? saved : { type: undefined, items: [] }
  const hasCopies =
    type !== undefined &&
    items.length > 0 &&
    FACTS[type].copies.some((name) => save?.includes(name))
  // The notice arrives once, and not again with each answer.
  const areAnswered = items.every(({ id }) => find(id) !== undefined)
  const old =
    hasCopies && areAnswered ? countOldCopies({ type, items }, save, find) : 0

  let oldText: string | undefined
  if (type && old > 0 && !isHidden) {
    const missing = items.filter(({ id }) => find(id) === null).length
    oldText = isInModal
      ? oldCopiesText(old, type)
      : openToUpdateText(old, type, missing)
  }
  // What the page had when it opened is read with it. This is for what arrives.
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

  /** The updates that wait for Centra, each one of a store and a language. */
  const [running, setRunning] = useState<string[]>([])
  const place = JSON.stringify([catalogue.source, language])

  const update = async () => {
    announce('Updating…')
    setRunning((now) => [...now, place])
    const fresh = await catalogue.renew()
    setRunning((now) => now.filter((one) => one !== place))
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
    story.writeCopies(next)
    setUpdated(next)
    announce(UPDATED_COPIES)
  }

  return {
    /** What to say of the old ones, if any. */
    text: oldText,
    /** How many are old. */
    old,
    /** Whether every item was read, or is missing. */
    areAnswered,
    /** Whether there is anything to compare. */
    hasCopies,
    /** Nobody knows yet whether some are old. */
    isChecking: hasCopies && !areAnswered && catalogue.isLoading,
    isUpdating: running.includes(place),
    isUpdated: updated === saved,
    update,
  }
}

type NoticeProps = {
  copies: Omit<ReturnType<typeof useCopies>, 'text'>
  catalogue: Pick<
    ReturnType<typeof useCatalogue>,
    'failure' | 'isTrying' | 'problem' | 'retry' | 'typeProblem'
  >
  type?: ItemType
}

/**
 * The line of the modal with "Update". It is there from the first render when
 * something is old, or nobody knows it yet, and then stays while something is
 * picked: what comes and goes is only what it says, so the list under it keeps
 * its place.
 */
export const useCopiesNotice = ({
  copies: {
    old,
    areAnswered,
    hasCopies,
    isChecking,
    isUpdating,
    isUpdated,
    update,
  },
  catalogue: { failure, isTrying, problem, retry, typeProblem },
  type = 'product',
}: NoticeProps): PickerNotice | undefined => {
  const [isNeeded, setIsNeeded] = useState(false)
  if (!isNeeded && (old > 0 || isChecking)) setIsNeeded(true)
  if (!isNeeded || !hasCopies) return undefined

  const short = old > 0 ? `${old} to update` : undefined
  const oldNotice = {
    text: oldCopiesText(old, type),
    look: 'warning',
    short,
  } as const
  if (isUpdating) {
    return {
      // Any change of the selection also writes the copies that are known.
      ...(short ? oldNotice : { text: 'Getting fresh data…' }),
      action: { label: 'Updating…', isBusy: true, onPress: update },
    }
  }
  if (failure) {
    const action = {
      label: isTrying ? 'Trying…' : 'Try again',
      isBusy: isTrying,
      // What failed is the update, unless something was never read.
      onPress: areAnswered ? update : retry,
    }
    return {
      text: STOPPED[failure],
      look: 'error',
      short,
      action: canTryAgain(failure) ? action : undefined,
    }
  }
  const unsupported = problem ?? typeProblem
  if (unsupported) return { text: unsupported, look: 'error' }
  if (isChecking) return { text: 'Checking for new data…' }
  if (short) {
    const action = { label: 'Update', isBusy: false, onPress: update }
    return { ...oldNotice, action }
  }
  return isUpdated
    ? { text: UPDATED_COPIES, look: 'success' }
    : { text: NO_OLD_COPIES }
}
