type Entry<Value> = { value: Value; expires: number }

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
 * Requests that arrive together share one read. A value takes a place only once
 * it is read, so reads that fail never push out another one.
 */
export const createCache = <Value>(mostEntries: number) => {
  const entries = new Map<string, Entry<Value>>()
  const reads = new Map<string, Promise<Value>>()

  return async ({ key, seconds, fresh, read }: Read<Value>): Promise<Value> => {
    if (!fresh) {
      const current = reads.get(key)
      if (current) return current
      const known = entries.get(key)
      if (known && known.expires > Date.now()) return known.value
    }

    // It is too old, or someone asked for a newer one. A `Map` would also keep
    // the place of a key that it already had, and the oldest goes first.
    entries.delete(key)
    const expires = Date.now() + seconds * 1000
    const current = read()
    reads.set(key, current)
    // Another request can ask for fresh data meanwhile, and its answer is newer.
    const isLatest = () => reads.get(key) === current
    try {
      const value = await current
      if (isLatest()) {
        entries.set(key, { value, expires })
        const [oldest] = entries.keys()
        if (entries.size > mostEntries && oldest !== undefined) {
          entries.delete(oldest)
        }
      }
      return value
    } finally {
      if (isLatest()) reads.delete(key)
    }
  }
}
