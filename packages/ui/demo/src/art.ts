export type Shape =
  | 'chair'
  | 'table'
  | 'lamp'
  | 'mug'
  | 'plate'
  | 'cushion'
  | 'throw'
  | 'shirt'
  | 'trousers'
  | 'vase'

type Part = [path: string, tone?: 'dark' | 'light']

const TONES = {
  dark: 'fill="#000" opacity="0.16"',
  light: 'fill="#fff" opacity="0.22"',
}

const ART: Record<Shape, Part[]> = {
  chair: [
    ['M33 20h30l-2 32H35z'],
    ['M37 24h22l-1 9H38z', 'light'],
    ['M29 50h38l3 9H26z'],
    ['M26 59h44v3H26z', 'dark'],
    ['M29 62h4l-2 20h-4zM63 62h4l2 20h-4z'],
    ['M37 62h3v15h-3zM56 62h3v15h-3z', 'dark'],
  ],
  table: [
    ['M12 40h72l3 6H9z'],
    ['M9 46h78v4H9z', 'dark'],
    ['M17 50h5l-3 30h-4zM74 50h5l2 30h-4z'],
    ['M28 50h4v22h-4zM64 50h4v22h-4z', 'dark'],
  ],
  lamp: [
    ['M26 46a22 24 0 0 1 44 0z'],
    ['M32 44a17 19 0 0 1 12-18c-5 5-7 11-7 18z', 'light'],
    ['M26 46h44v3H26z', 'dark'],
    ['M46 49h4v27h-4zM34 76h28v5H34z'],
  ],
  mug: [
    ['M26 32h38v36a10 10 0 0 1-10 10H36a10 10 0 0 1-10-10z'],
    ['M64 40h5a10 10 0 0 1 0 22h-5v-5h4a5 5 0 0 0 0-12h-4z'],
    ['M31 38h5v32h-1a4 4 0 0 1-4-4z', 'light'],
    ['M26 32a19 4 0 1 0 38 0a19 4 0 1 0-38 0', 'dark'],
  ],
  plate: [
    ['M15 48a33 33 0 1 0 66 0a33 33 0 1 0-66 0'],
    ['M25 48a23 23 0 1 0 46 0a23 23 0 1 0-46 0', 'dark'],
    ['M26.500 48a21.500 21.500 0 1 0 43 0a21.500 21.500 0 1 0-43 0'],
    ['M23 38a28 28 0 0 1 17-16l1 3a25 25 0 0 0-15 14z', 'light'],
  ],
  cushion: [
    ['M20 22c10 4 46 4 56 0-4 10-4 42 0 52-10-4-46-4-56 0 4-10 4-42 0-52z'],
    ['M28 29c8 2 20 2 26 1-10 4-20 14-24 26-1-10-1-20-2-27z', 'light'],
    ['M76 74c-10-4-46-4-56 0 1-2 2-5 2-8 14-3 38-3 52 0 0 3 1 6 2 8z', 'dark'],
  ],
  throw: [
    ['M22 24h52v46H22z'],
    ['M22 40h52v3H22zM22 46h52v1.500H22zM22 62h52v3H22z', 'dark'],
    ['M22 24h52v6H22z', 'light'],
    ['M23 70h2v9h-2zM33 70h2v9h-2zM43 70h2v9h-2zM53 70h2v9h-2zM63 70h2v9h-2z'],
    ['M71 70h2v9h-2z'],
  ],
  shirt: [
    ['M36 20c3 6 21 6 24 0l20 10-7 16-9-4v36H32V42l-9 4-7-16z'],
    ['M32 42l2-8 1 44h-3zM64 42l-2-8-1 44h3z', 'dark'],
    ['M36 20c3 6 21 6 24 0l3 1.500c-5 9-25 9-30 0z', 'dark'],
  ],
  trousers: [
    ['M32 16h32l5 64H53l-5-42-5 42H27z'],
    ['M32 16h32l.4 5H31.600zM47 24h2v14l-1 4-1-4z', 'dark'],
    ['M34 24h4l-4 52h-4z', 'light'],
  ],
  vase: [
    [
      'M40 18h16v12c0 6 14 12 14 28 0 14-8 22-22 22s-22-8-22-22c0-16 14-22 14-28z',
    ],
    ['M37 42c-5 6-6 14-4 22 1 3 4 5 5 3-2-8-1-16 3-23 1-3-2-4-4-2z', 'light'],
    ['M40 18h16v4H40z', 'dark'],
  ],
}

const partsOf = (shape: Shape) =>
  ART[shape]
    .map(([path, tone]) => `<path d="${path}" ${tone ? TONES[tone] : ''}/>`)
    .join('')

/** The address of an SVG, which an `img` can load. */
const addressOf = (attributes: string, content: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${content}</svg>`,
  )}`

/** A drawing instead of a photo. */
export const pictureOf = (shape: Shape, colour: string) =>
  addressOf(
    `viewBox="0 0 96 96" fill="${colour}"`,
    `<path fill="#f1f0ed" d="M0 0h96v96H0z"/>${partsOf(shape)}`,
  )

type Placed = {
  shape: Shape
  colour: string
  /** Of the corner of its drawing, in a room of 240 by 180. */
  x: number
  y: number
  scale: number
}

/** A room with some products in it, for a look. */
export const sceneOf = (products: Placed[]) =>
  addressOf(
    'viewBox="0 0 240 180" width="1200" height="900"',
    `<path fill="#e4e0d6" d="M0 0h240v138H0z"/><path fill="#c9b99f" d="M0 138h240v42H0z"/><path fill="#fff" opacity=".5" d="M0 134h240v4H0z"/>${products
      .map(
        ({ shape, colour, x, y, scale }) =>
          `<g fill="${colour}" transform="translate(${x} ${y}) scale(${scale})">${partsOf(shape)}</g>`,
      )
      .join('')}`,
  )
