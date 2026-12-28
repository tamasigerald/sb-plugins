import { useState } from 'react'
import type { PickerNotice } from 'ui/components/picker'
import type { useCatalogue } from 'ui/hooks/use-catalogue'
import { useArrivingText, useSavedCopies } from 'ui/hooks/use-saved-copies'
import type { CopyName, ItemType } from 'ui/lib/item-types'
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
  language: string
  save: CopyName[] | undefined
  catalogue: ReturnType<typeof useCatalogue>
  /** Where the copies are updated. The field only says that some are old. */
  isInModal: boolean
  /** There is an error to say instead. */
  isHidden: boolean
}

/** The copies of the option `save`, and what to say of the old ones. */
export const useCopies = ({
  story: { saved, latest, writeCopies },
  language,
  save,
  catalogue,
  isInModal,
  isHidden,
}: Props) => {
  const selection = typeof saved === 'object' ? saved : undefined
  const copies = useSavedCopies({
    story: { content: saved, selection, latest, writeCopies },
    language,
    save,
    catalogue,
  })
  let text: string | undefined
  if (selection?.type && copies.old > 0 && !isHidden) {
    const { type, items } = selection
    const missing = items.filter(({ id }) => catalogue.find(id) === null).length
    text = isInModal
      ? oldCopiesText(copies.old, type)
      : openToUpdateText(copies.old, type, missing)
  }
  useArrivingText(text)
  return { ...copies, text }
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
