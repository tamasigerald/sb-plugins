import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { findNewVersion, noticeOf } from '#lib/new-version'
import { leave, leftByPrevious } from '#lib/previous-page'

/** What the page before found, so that it is there when the modal opens. */
const PREVIOUS = 'new-version'

type Options = {
  /** The plugin's folder in `plugins/`, such as `centra-bundles`. */
  plugin: string
  /** The version in the plugin's `package.json`. */
  version: string
  /** The option `updates`. With `off`, GitHub is never asked. */
  updates: string | undefined
  /** From the SDK's `data`. */
  storyId: number | undefined
  /** From the SDK's `actions`. */
  requestUserContext: () => Promise<{ isSpaceAdmin: boolean }>
}

/**
 * The newer version of the plugin, for `VersionLine`. Call it where the plugin
 * starts: the modal is a page of its own, which takes the notice from this one.
 *
 * Only a space admin is told, and only a space admin's browser asks GitHub.
 */
export const useNewVersion = ({
  plugin,
  version,
  updates,
  storyId,
  requestUserContext,
}: Options) => {
  const isOff = updates?.trim().toLowerCase() === 'off'
  const [newVersion, setNewVersion] = useState(() =>
    isOff ? undefined : noticeOf(plugin, version, leftByPrevious(PREVIOUS)),
  )
  const isKnown = useRef(newVersion !== undefined)
  useEffect(() => leave(PREVIOUS, newVersion?.version), [newVersion])
  const isAdmin = useEffectEvent(async () => {
    try {
      return (await requestUserContext()).isSpaceAdmin === true
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (isKnown.current) {
      isKnown.current = false
      return
    }
    setNewVersion(undefined)
    if (isOff) return
    let isCurrent = true
    const look = async () => {
      if (!(await isAdmin()) || !isCurrent) return
      const found = await findNewVersion({ plugin, version, storyId })
      if (isCurrent) setNewVersion(found)
    }
    look()
    return () => {
      isCurrent = false
    }
  }, [isOff, plugin, version, storyId])

  return newVersion
}
