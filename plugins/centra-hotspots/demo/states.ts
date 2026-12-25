import type { Look } from '../src/look'
import { ROOM, SHELF, STAIRS } from './scenes'

const MISSING = 3987
const ids = [4700, 9001, 4811, 507, 4110, 9006, 4706, 9005, 4819, 4200, 4301]
const products = [...ids, MISSING].map((id) => ({ id }))

const LOOK: Look = {
  view: 'points',
  image: { id: 1, filename: ROOM },
  products,
  points: [
    { x: 47.5, y: 62, products: [4700, 9001, 4811, 507] },
    { x: 27, y: 60, products: [4110] },
    { x: 29.4, y: 61.6, products: [9006, 4700] },
    { x: 68.5, y: 52, products: [MISSING, 4706] },
    { x: 100, y: 88, products: [9005] },
  ],
}

type State = {
  look: Look
  options?: Record<string, string>
  /** How the proxy answers until "Try again". */
  proxy?: 'silent' | 'broken'
}

const withImage = (filename: string): Look => ({
  ...LOOK,
  image: { id: 2, filename },
})

/** Each one has its link in the page. */
export const STATES = {
  ready: { look: LOOK },
  unplaced: { look: { ...LOOK, points: [] } },
  empty: { look: { ...LOOK, products: [], points: [] } },
  loading: { look: LOOK, proxy: 'silent' },
  error: { look: LOOK, proxy: 'broken' },
  limit: { look: LOOK, options: { max: '12' } },
  list: { look: { ...LOOK, view: 'list' } },
  tall: { look: withImage(STAIRS) },
  wide: { look: withImage(SHELF) },
  broken: { look: withImage('https://example.invalid/deleted.jpg') },
} satisfies Record<string, State>

export const stateOf = (name: string | null): State =>
  Object.entries(STATES).find(([one]) => one === name)?.[1] ?? STATES.ready
