type Entry<Value> = { value: Promise<Value>; expires: number }

type Read<Value> = {
  key: string
  /** How long the value is remembered. */
  seconds: number
  /** Reads it again, even if it is remembered. */
  fresh?: boolean
  read: () => Promise<Value>
}

/**
 * Remembers values for some seconds. When it is full, the oldest one goes.
 * Requests that arrive together share one read, and a failed one isn't kept.
 */
export const createCache = <Value>(mostEntries: number) => {
  const entries = new Map<string, Entry<Value>>()

  return async ({ key, seconds, fresh, read }: Read<Value>): Promise<Value> => {
    const known = entries.get(key)
    if (known && !fresh && known.expires > Date.now()) return known.value

    const entry = { value: read(), expires: Date.now() + seconds * 1000 }
    // A `Map` keeps the place of a key that it already had, and the oldest goes first.
    entries.delete(key)
    entries.set(key, entry)
    const [oldest] = entries.keys()
    if (entries.size > mostEntries && oldest !== undefined) {
      entries.delete(oldest)
    }
    try {
      return await entry.value
    } catch (error) {
      if (entries.get(key) === entry) entries.delete(key)
      throw error
    }
  }
}
