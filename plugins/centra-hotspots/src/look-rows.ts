import { labelOf, type Row } from 'ui/lib/item-rows'
import type { Point } from './look'

const inWords = new Intl.ListFormat('en-GB')

/** A product where the editor sees it, with the numbers of its points. */
export type ProductRow = Row & { in: number[] }

export const nameOfRow = (row: Row) => labelOf('product', row)

/** The numbers, from 1, of the points that a product is in. */
export const numbersOf = (id: number, points: Point[]) =>
  points.flatMap(({ products }, index) =>
    products.includes(id) ? [index + 1] : [],
  )

/** "In points 1 and 3" */
export const placedText = (numbers: number[]) =>
  `In ${numbers.length === 1 ? 'point' : 'points'} ${inWords.format(numbers.map(String))}`

/** "49% across, 40% down" */
export const placeText = ({ x, y }: { x: number; y: number }) =>
  `${Math.round(x)}% across, ${Math.round(y)}% down`

export const inList = (names: string[]) => inWords.format(names)
