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
   * Whether it failed only for who started the read. For everyone else it is as
   * if that read had never started, and those who wait for it ask again.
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
  /** The reads under way, in the order in which they started. */
  const reads = new Map<string, Promise<Value>[]>()
  const readsOf = (key: string) => reads.get(key) ?? []
  const setReads = (key: string, underWay: Promise<Value>[]) => {
    if (underWay.length > 0) reads.set(key, underWay)
    else reads.delete(key)
  }

  return async ({
    key,
    seconds,
    fresh,
    read,
    isOnlyTheirs = () => false,
  }: Read<Value>): Promise<Value> => {
    while (!fresh) {
      const current = readsOf(key).at(-1)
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
    setReads(key, [...readsOf(key), current])
    /**
     * Ends this read and those that started before it, whose answers are older.
     * `false` when a later one already ended it.
     */
    const end = () => {
      const place = readsOf(key).indexOf(current)
      if (place === -1) return false
      setReads(key, readsOf(key).slice(place + 1))
      return true
    }
    try {
      const value = await current
      if (end()) memory.set(key, value, expires)
      return value
    } catch (error) {
      if (isOnlyTheirs(error)) {
        const others = readsOf(key).filter((other) => other !== current)
        setReads(key, others)
      } else if (end()) {
        memory.delete(key)
      }
      throw error
    }
  }
}
