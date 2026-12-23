const REPOSITORY = 'tamasigerald/sb-plugins'
const MANIFEST = `https://raw.githubusercontent.com/${REPOSITORY}/main/.release-please-manifest.json`

/** Only final versions: whatever else the file says is no version. */
const VERSION = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/

export type NewVersion = {
  version: string
  /** Where its changes are. Built here, never read from the file. */
  link: string
  /** A breaking change may be in it, by the rules of the README. */
  mayNeedChanges: boolean
}

const partsOf = (version: unknown) => {
  const parts = typeof version === 'string' && VERSION.exec(version)
  return parts ? parts.slice(1).map(Number) : undefined
}

/** What to tell a space admin about the latest version, if it is newer. */
export const noticeOf = (
  plugin: string,
  current: string,
  latest: unknown,
): NewVersion | undefined => {
  const now = partsOf(current)
  const next = partsOf(latest)
  if (!now || !next) return undefined
  const changed = next.findIndex((part, index) => part !== now[index])
  if (changed === -1 || Number(next[changed]) < Number(now[changed])) {
    return undefined
  }
  const version = next.join('.')
  return {
    version,
    link: `https://github.com/${REPOSITORY}/releases/tag/${plugin}-v${version}`,
    mayNeedChanges: changed === 0 || (changed === 1 && now[0] === 0),
  }
}

const readManifest = async (plugin: string): Promise<unknown> => {
  const response = await fetch(MANIFEST, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) return undefined
  const versions = await response.json()
  const version = versions?.[`plugins/${plugin}`]
  return partsOf(version) ? version : undefined
}

// Storyblok loads a plugin again each time its block is opened, and once for
// each of its fields, so the answer is kept for the story in the tab's storage.
// Where the browser denies it or has no room, only this page remembers.
const memory = new Map<string, string>()

const recall = (key: string) => {
  try {
    return memory.get(key) ?? sessionStorage.getItem(key)
  } catch {
    return null
  }
}

const remember = (key: string, value: string) => {
  try {
    sessionStorage.setItem(key, value)
    memory.delete(key)
  } catch {
    memory.set(key, value)
  }
}

/**
 * One at a time, also between the fields of a story, which are separate pages.
 * Without a turn where there are no locks, or where the browser refuses them:
 * Chrome does it in the same places as the storage. Work that failed runs again
 * too, so it must not repeat what it already asked.
 */
const inTurn = async <Result>(name: string, work: () => Promise<Result>) => {
  try {
    return await navigator.locks.request(name, work)
  } catch {
    return work()
  }
}

type Question = {
  plugin: string
  version: string
  storyId: number | undefined
}

/**
 * Asks GitHub at most once for each plugin, each time a story is opened. Where
 * nothing can be stored, it is once each time the page loads. It never fails.
 */
export const findNewVersion = async ({
  plugin,
  version,
  storyId,
}: Question) => {
  const key = `sb-plugins/${plugin}/latest`
  const story = String(storyId)
  try {
    const latest = await inTurn(key, async () => {
      const stored = JSON.parse(recall(key) ?? 'null')
      if (stored?.story === story) return stored.latest
      // Written before asking, so a request that fails isn't repeated.
      remember(key, JSON.stringify({ story }))
      const answer = await readManifest(plugin)
      remember(key, JSON.stringify({ story, latest: answer }))
      return answer
    })
    return noticeOf(plugin, version, latest)
  } catch {
    return undefined
  }
}
