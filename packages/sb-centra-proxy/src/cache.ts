type Entry<Value> = { value: Value; expires: number }

/** Keeps values until they expire. When it is full, the oldest one goes. */
export const createMemory = <Value>(mostEntries: number) => {
  const entries = new Map<string, Entry<Value>>()

  return {
    /** `undefined` when it isn't there, or is too old. */
    get: (key: string): Value | undefined => {
      const known = entries.get(key)
      return known && known.expires > Date.now() ? known.value : undefined
    },
    set: (key: string, value: Value, expires: number) => {
      // A `Map` would keep the place of a key that it already had.
      entries.delete(key)
      entries.set(key, { value, expires })
      const [oldest] = entries.keys()
      if (entries.size > mostEntries && oldest !== undefined) {
        entries.delete(oldest)
      }
    },
    delete: (key: string) => {
      entries.delete(key)
    },
  }
}

type Read<Value> = {
  key: string
  /** How long the value is remembered. */
  seconds: number
  /** Reads it again, even if it is remembered. */
  fresh?: boolean
  read: () => Promise<Value>
  /**
   * Whether it failed only for who started the read. What was remembered then
   * stays, and the others who wait for that read ask again.
   */
  isOnlyTheirs?: (error: unknown) => boolean
}

/**
 * Remembers what is read, for some seconds. Requests that arrive together share
 * one read. A value takes a place only once it is read, so reads that fail never
 * push out another one.
 */
export const createCache = <Value extends number | object | null>(
  mostEntries: number,
) => {
  const memory = createMemory<Value>(mostEntries)
  const reads = new Map<string, Promise<Value>>()

  return async ({
    key,
    seconds,
    fresh,
    read,
    isOnlyTheirs = () => false,
  }: Read<Value>): Promise<Value> => {
    while (!fresh) {
      const current = reads.get(key)
      if (!current) {
        const known = memory.get(key)
        if (known !== undefined) return known
        break
      }
      try {
        return await current
      } catch (error) {
        if (!isOnlyTheirs(error)) throw error
      }
    }

    const expires = Date.now() + seconds * 1000
    const current = read()
    reads.set(key, current)
    // Another request can ask for fresh data meanwhile, and its answer is newer.
    const isLatest = () => reads.get(key) === current
    try {
      const value = await current
      if (isLatest()) memory.set(key, value, expires)
      return value
    } catch (error) {
      if (isLatest() && !isOnlyTheirs(error)) memory.delete(key)
      throw error
    } finally {
      if (isLatest()) reads.delete(key)
    }
  }
}
