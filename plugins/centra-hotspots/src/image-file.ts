/** What the address of an image says about it. */

const urlOf = (filename: string) =>
  URL.canParse(filename) ? new URL(filename) : undefined

/** "/f/1001/1200x800/abc/table.jpg", or "/g/…" in a shared library. */
const SIZE = /^\/[fg]\/\d+\/(\d+)x(\d+)\//

/** Its width divided by its height. A file of Storyblok says it, but not an SVG. */
export const ratioOf = (filename: string) => {
  const [, width, height] = SIZE.exec(urlOf(filename)?.pathname ?? '') ?? []
  const ratio = Number(width) / Number(height)
  return ratio > 0 && ratio < Number.POSITIVE_INFINITY ? ratio : undefined
}

/** Where Storyblok has its assets, in each region. */
const ASSETS = /^a2?(-[a-z]+)?\.storyblok\.com$|^a2?\.storyblokchina\.cn$/
/** What Storyblok makes smaller. An SVG has no size, and a GIF can move. */
const CAN_SHRINK = /\.(avif|jpe?g|png|webp)$/i
/** The widest field, on a screen with two pixels for each one. */
const WIDEST = 900
/** The widest modal, on the same screen. */
export const WIDEST_EDITOR = 2400

/**
 * What to load, in this order: the next one is for when one can't be loaded.
 *
 * Storyblok keeps the address of a file that is replaced, and a browser keeps the
 * old file for a year. With the time when the field was opened, it asks again.
 * This is only for loading, and never what is saved.
 */
export const sourcesOf = (
  filename: string,
  openedAt: number,
  widest = WIDEST,
) => {
  const url = urlOf(filename)
  if (!url || !ASSETS.test(url.hostname)) return [filename]
  const canShrink = !url.search && !url.hash && CAN_SHRINK.test(url.pathname)
  url.searchParams.set('v', String(openedAt))
  return canShrink
    ? [`${filename}/m/${widest}x0/filters:no_upscale()?v=${openedAt}`, url.href]
    : [url.href]
}

/** "table.jpg" */
export const nameOf = (filename: string) => {
  const url = urlOf(filename)
  if (!url || !/^https?:$/.test(url.protocol)) return undefined
  const name = url.pathname.split('/').at(-1) ?? ''
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}
