import { countText } from 'ui/lib/item-types'
import { limitOf, missingText } from 'ui/lib/limits'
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

/** How complete a look is, what is wrong with it, and the next step. */
export const summaryOf = (
  look: Look,
  {
    missing,
    max,
    hasError,
    isCovered,
  }: {
    missing: number
    max?: number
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
    }
  }
  const unplaced = look.view === 'points' ? unplacedOf(look).length : 0
  const counted = countText(count, 'product')
  const limit = limitOf(count, 'product', { max })
  const missed = missing > 0 ? missingText(missing, limit) : undefined
  const counts = [
    counted,
    unplaced > 0 && `${unplaced} unplaced`,
    isCovered && missing > 0 && `${missing} missing`,
  ]
  return {
    title: counts.filter(Boolean).join(', '),
    description: missed ?? viewText(look, unplaced),
    problem: limit && (missed ?? limit.text),
    action: 'Edit look',
  }
}
