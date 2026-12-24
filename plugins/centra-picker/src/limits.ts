import type { Options } from './options'
import { countText, type ItemType } from './types'

/**
 * Fewer or more items than the installer allows, and what to do about it. The
 * selection is saved all the same. Without a type, it can be of several.
 */
export const limitText = (
  count: number,
  type: ItemType | undefined,
  { min = 0, max = Number.POSITIVE_INFINITY }: Pick<Options, 'min' | 'max'>,
) => {
  if (count < min) return `Pick at least ${countText(min, type)}.`
  if (count <= max) return undefined
  const verb = max === 1 ? 'is' : 'are'
  return `Only ${countText(max, type)} ${verb} allowed. Remove ${count - max}.`
}
