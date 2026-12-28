import { countText, type ItemType } from './item-types'

export type Limit = {
  text: string
  /** Where something else has to fit next to it. */
  short: string
}

/**
 * Fewer or more items than the installer allows, and what to do about it. The
 * selection is saved all the same. Without a type, it can be of several.
 */
export const limitOf = (
  count: number,
  type: ItemType | undefined,
  { min = 0, max = Number.POSITIVE_INFINITY }: { min?: number; max?: number },
): Limit | undefined => {
  if (count < min) {
    return {
      text: `Pick at least ${countText(min, type)}.`,
      short: `Pick ${min - count} more.`,
    }
  }
  if (count <= max) return undefined
  const short = `Remove ${count - max}.`
  const verb = max === 1 ? 'is' : 'are'
  return {
    text: `Only ${countText(max, type)} ${verb} allowed. ${short}`,
    short,
  }
}

/**
 * What the mark of the missing ones means, once for all of them. With a limit
 * it is shorter, because both have to fit in two lines.
 */
export const missingText = (count: number, limit?: Limit) =>
  limit
    ? `${limit.short} ${count} missing, maybe inactive or not sold here.`
    : `${count} missing, maybe inactive or outside the proxy’s markets.`

/** What the field says of the copies of `save`, with the missing ones too. */
export const oldCopiesText = (
  count: number,
  type: ItemType,
  missing: number,
) => {
  const verb = count === 1 ? 'has' : 'have'
  return missing > 0
    ? `${missing} missing. ${count} ${verb} new data in Centra.`
    : `${countText(count, type)} ${verb} new data in Centra.`
}

/** The store reads the published story, and a plugin can't publish it. */
export const UPDATED_COPIES =
  'Updated. Publish the story to show it in the store.'
