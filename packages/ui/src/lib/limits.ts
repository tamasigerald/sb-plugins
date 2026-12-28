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

const haveNewData = (count: number) =>
  `${count === 1 ? 'has' : 'have'} new data`

/**
 * What is said of the copies of `save`, next to "Update". With the missing ones
 * where nothing else counts them.
 */
export const oldCopiesText = (count: number, type: ItemType, missing = 0) =>
  missing > 0
    ? `${missing} missing. ${count} ${haveNewData(count)} in Centra.`
    : `${countText(count, type)} ${haveNewData(count)} in Centra.`

/**
 * The same in the field of `centra-picker`, which can only be opened. With the
 * missing ones it is shorter, because both have to fit in two lines.
 */
export const openToUpdateText = (
  count: number,
  type: ItemType,
  missing: number,
) =>
  missing > 0
    ? `${missing} missing. ${count} ${haveNewData(count)}. Open to update.`
    : `${oldCopiesText(count, type)} Open to update.`

/** The store reads the published story, and a plugin can't publish it. */
export const UPDATED_COPIES =
  'Updated. Publish the story to show it in the store.'

/** Also true of a missing item, whose copy nobody can compare. */
export const NO_OLD_COPIES = 'No new data in Centra.'
