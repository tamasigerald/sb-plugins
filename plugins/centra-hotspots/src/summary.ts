import { countText } from 'ui/lib/item-types'
import {
  limitOf,
  missingText,
  oldCopiesText,
  UPDATED_COPIES,
} from 'ui/lib/limits'
import { type Look, unplacedOf } from './look'

export const NOT_AN_IMAGE =
  'That file isn’t an image. Choose a JPG, PNG, WebP or SVG.'
export const BROKEN_IMAGE =
  'The image can’t be loaded. It may be deleted, so choose another one.'

/** "2 points" */
export const pointsText = (count: number) =>
  `${count} ${count === 1 ? 'point' : 'points'}`

/** What the store does with the products, when nothing is wrong with them. */
const viewText = ({ view, products, points }: Look, unplaced: number) => {
  if (view === 'list') {
    return points.length > 0
      ? 'Shown as a list, without its points'
      : 'Shoppers see them as a list'
  }
  // Two products can share a point, so the points alone don't explain the count.
  const placed = products.length - unplaced
  const places =
    placed > 0 ? `${placed} placed on ${pointsText(points.length)}. ` : ''
  return unplaced > 0
    ? `${places}The store shows unplaced ones only in its list.`
    : 'Each point opens its own products'
}

/** How many products there are, or why the look is wrong. */
export type CountText = { text: string; isWrong: boolean }

/** Whether no other product can be added. */
export const isFull = (count: number, max?: number) =>
  max !== undefined && count >= max

/** "12 of 12 products. Remove 1 to add more." Longer, a phone of 320 px cuts it. */
export const fullText = (count: number, max: number) =>
  count > max
    ? (limitOf(count, 'product', { max })?.text ?? '')
    : `${count} of ${countText(max, 'product')}. Remove 1 to add more.`

/** The line over the list of the editor. */
export const countOf = (
  look: Look,
  { missing, max }: { missing: number; max?: number },
): CountText => {
  const count = look.products.length
  if (max !== undefined && count >= max)
    return { text: fullText(count, max), isWrong: count > max }
  const unplaced = look.view === 'points' ? unplacedOf(look).length : 0
  const counts = [
    max === undefined
      ? countText(count, 'product')
      : `${count} of ${countText(max, 'product')}`,
    unplaced > 0 && `${unplaced} unplaced`,
    missing > 0 && `${missing} missing`,
  ]
  return { text: counts.filter(Boolean).join(', '), isWrong: false }
}

/** What is over the image of the editor. */
export const imageTextOf = (
  look: Look,
  {
    points,
    isBroken,
    canDrag,
  }: {
    /** With the one that is being made. */
    points: number
    isBroken: boolean
    /** Whether the list is next to the image. */
    canDrag: boolean
  },
): { title: string; text: string; isWrong?: boolean } => {
  const isList = look.view === 'list'
  const titleOfPoints = points > 0 ? pointsText(points) : 'No points yet'
  const title = isList ? 'Shown as a list' : titleOfPoints
  if (isBroken) return { title, text: BROKEN_IMAGE, isWrong: true }
  if (isList) {
    const kept =
      points === 1
        ? 'The point is kept, but not shown.'
        : `The ${pointsText(points)} are kept, but not shown.`
    return {
      title,
      text: points > 0 ? kept : 'Shoppers see the products in this order.',
    }
  }
  if (canDrag)
    return {
      title,
      text: 'Press the image where a product is, or drag one there.',
    }
  const unplaced = unplacedOf(look).length
  const left = unplaced > 0 ? `${unplaced} unplaced. ` : ''
  return { title, text: `${left}Press the image to add a point.` }
}

/** How complete a look is, what is wrong with it, and the next step. */
export const summaryOf = (
  look: Look,
  {
    missing,
    max,
    hasError,
    isCovered,
    old,
    isUpdated,
  }: {
    missing: number
    max?: number
    /** How many copies of the option `save` are old. */
    old: number
    /** Whether they were just updated. */
    isUpdated: boolean
    hasError: boolean
    /** Whether another error takes the place of the text that has the missing ones. */
    isCovered: boolean
  },
) => {
  const count = look.products.length
  if (count === 0) {
    return {
      title: hasError ? 'No products' : 'No products yet',
      description: 'Pick the ones that appear in the image',
      action: 'Pick products',
      shortTitle: undefined,
      isLong: false,
      hasMissing: false,
    }
  }
  const unplaced = look.view === 'points' ? unplacedOf(look).length : 0
  const counted = countText(count, 'product')
  const limit = limitOf(count, 'product', { max })
  const missed = missing > 0 ? missingText(missing, limit) : undefined
  // Neither is said next to an error.
  const canTell = !isCovered && !limit
  const notice =
    canTell && old > 0 ? oldCopiesText(old, 'product', missing) : undefined
  const updated = canTell && isUpdated ? UPDATED_COPIES : undefined
  const hasMissing = missing > 0 && (isCovered || updated !== undefined)
  const missingCount = hasMissing && `${missing} missing`
  const counts = [
    counted,
    unplaced > 0 && `${unplaced} unplaced`,
    missingCount,
  ].filter(Boolean)
  return {
    title: counts.join(', '),
    /** The same counts, where numbers of three digits don't fit. */
    shortTitle:
      count > 99 && unplaced > 0
        ? [`${unplaced} of ${count} unplaced`, missingCount]
            .filter(Boolean)
            .join(', ')
        : undefined,
    /** Whether something is counted next to the products. */
    isLong: counts.length > 1,
    /** Whether the missing ones are, because the text says something else. */
    hasMissing,
    /** That some copies are old, which "Update" corrects. */
    notice,
    description: notice ?? updated ?? missed ?? viewText(look, unplaced),
    problem: limit && (missed ?? limit.text),
    action: 'Edit look',
  }
}
