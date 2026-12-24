import type { Options } from './options'
import { countText, type ItemType } from './types'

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
  { min = 0, max = Number.POSITIVE_INFINITY }: Pick<Options, 'min' | 'max'>,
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
