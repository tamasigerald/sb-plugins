// Invented rooms, drawn, with other proportions than the one of the demo mode.
import { pictureOf } from 'ui/demo/art'

type Shape = Parameters<typeof pictureOf>[0]

/** A drawing without the grey square behind it. */
const thing = (
  shape: Shape,
  colour: string,
  x: number,
  y: number,
  size: number,
) => {
  const svg = decodeURIComponent(pictureOf(shape, colour).split(',')[1] ?? '')
  return svg
    .replace(/<path fill="#f1f0ed"[^>]*>/, '')
    .replace(
      '<svg ',
      `<svg x="${x}" y="${y}" width="${size}" height="${size}" `,
    )
}

const sceneOf = (width: number, height: number, parts: string[]) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`,
  )}`

const box = (colour: string, x: number, y: number, w: number, h: number) =>
  `<path fill="${colour}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`

export const ROOM = sceneOf(1200, 800, [
  box('#dedacd', 0, 0, 785, 600),
  box('#333f5f', 785, 0, 415, 600),
  box('#c9b99f', 0, 580, 1200, 220),
  box('#f4f5f7', 90, 75, 215, 245),
  box('#b8d0df', 105, 90, 87, 215),
  box('#b8d0df', 202, 90, 88, 215),
  '<ellipse cx="600" cy="720" rx="470" ry="60" fill="#ad7860"/>',
  thing('chair', '#8fb0c9', 145, 360, 410),
  thing('mug', '#e9e7e0', 420, 390, 125),
  thing('mug', '#6d4259', 475, 390, 125),
  thing('table', '#c8a678', 340, 390, 520),
  thing('lamp', '#b8694b', 520, 170, 250),
  thing('plate', '#eceae4', 670, 370, 160),
  thing('vase', '#6f7d55', 760, 270, 250),
  thing('cushion', '#97432c', 1010, 220, 180),
  thing('throw', '#d9cbb2', 870, 350, 400),
])

/** 1:2 */
export const STAIRS = sceneOf(600, 1200, [
  box('#dedacd', 0, 0, 600, 950),
  box('#8a6a45', 0, 950, 600, 250),
  thing('lamp', '#c8a678', 200, 20, 200),
  thing('cushion', '#97432c', 330, 400, 200),
  thing('vase', '#333f5f', 60, 620, 220),
  thing('chair', '#8fb0c9', 180, 720, 380),
])

/** 6:1 */
export const SHELF = sceneOf(2400, 400, [
  box('#e4e0d6', 0, 0, 1680, 400),
  box('#6f7d55', 1680, 0, 720, 400),
  box('#8a6a45', 0, 305, 2400, 24),
  thing('vase', '#333f5f', 60, 110, 250),
  thing('mug', '#b8694b', 330, 180, 150),
  thing('plate', '#e9e7e0', 520, 130, 200),
  thing('lamp', '#c8a678', 800, 95, 250),
  thing('mug', '#8fb0c9', 1130, 180, 150),
  thing('mug', '#6d4259', 1290, 180, 150),
  thing('cushion', '#d9cbb2', 1800, 120, 230),
  thing('vase', '#97432c', 2100, 110, 250),
])
