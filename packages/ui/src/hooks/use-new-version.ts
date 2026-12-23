import { useEffect, useEffectEvent, useState } from 'react'
import { findNewVersion, type NewVersion } from '#lib/new-version'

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
 * starts, so that the notice is there when the modal opens.
 *
 * Only an admin of the space is told, and only an admin's browser asks GitHub.
 */
export const useNewVersion = ({
  plugin,
  version,
  updates,
  storyId,
  requestUserContext,
}: Options) => {
  const [newVersion, setNewVersion] = useState<NewVersion>()
  const isOff = updates?.trim().toLowerCase() === 'off'
  const isAdmin = useEffectEvent(async () => {
    try {
      return (await requestUserContext()).isSpaceAdmin === true
    } catch {
      return false
    }
  })

  useEffect(() => {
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
