import { sceneOf } from 'ui/demo/art'
import type { Look } from '../look'

// Their IDs and colours in the invented store.
const [CHAIR, TABLE, LAMP, VASE] = [4107, 4200, 4301, 5002] as const

/** What the demo mode shows until something is saved: the chair is unplaced. */
export const DEMO_LOOK: Look = {
  view: 'points',
  image: {
    id: 1,
    filename: sceneOf([
      { shape: 'chair', colour: '#8fb0c9', x: 6, y: 57, scale: 1.3 },
      { shape: 'table', colour: '#d9cbb2', x: 92, y: 50, scale: 1.4 },
      { shape: 'lamp', colour: '#b8694b', x: 108, y: 57, scale: 0.6 },
      { shape: 'vase', colour: '#6f7d55', x: 165, y: 66, scale: 0.5 },
    ]),
  },
  products: [{ id: LAMP }, { id: TABLE }, { id: VASE }, { id: CHAIR }],
  points: [
    { x: 57, y: 43, products: [LAMP] },
    { x: 79, y: 62, products: [TABLE, VASE] },
  ],
}
