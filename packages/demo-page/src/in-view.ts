// Brings something in a modal into view without moving the page. In a frame,
// `scrollIntoView` and `focus` can also scroll the page around it. Safari does it
// under the fixed sheet too, so the store goes away from what changes.

/** Sides that only the style of the browser can work out count as 0. */
const px = (value: string) => Number.parseFloat(value) || 0

const SCROLLS = /auto|scroll/

/** How far a list goes until it shows what is between two edges. */
const nearest = (before: number, after: number) => {
  if (before < 0) return before
  return after > 0 ? Math.min(after, before) : 0
}

/**
 * Scrolls only what is in its own document, and only as far as it is needed.
 * `over` is how much of its list stays in view over it, in px. With it, the list
 * always goes there. With `isEnd`, what doesn't fit shows its end.
 */
export const bringInView = (one: Element, over?: number, isEnd = false) => {
  const page = one.ownerDocument.scrollingElement
  const margin = getComputedStyle(one)
  for (let box = one.parentElement; box; box = box.parentElement) {
    const isPage = box === page
    const style = getComputedStyle(box)
    const isDown = isPage || SCROLLS.test(style.overflowY)
    const isAcross = isPage || SCROLLS.test(style.overflowX)
    if (!isDown && !isAcross) continue
    const outer = box.getBoundingClientRect()
    const x = isPage ? 0 : outer.left + box.clientLeft
    const y = isPage ? 0 : outer.top + box.clientTop
    const { top, right, bottom, left } = one.getBoundingClientRect()
    // Something can stay over the edges of a list.
    const above =
      top - px(margin.scrollMarginTop) - y - px(style.scrollPaddingTop)
    const below =
      bottom +
      px(margin.scrollMarginBottom) +
      px(style.scrollPaddingBottom) -
      y -
      box.clientHeight
    if (isDown) {
      const least = isEnd && below > 0 ? below : nearest(above, below)
      box.scrollTop += over === undefined ? least : above - over
    }
    if (!isAcross) continue
    box.scrollLeft += nearest(
      left - px(margin.scrollMarginLeft) - x - px(style.scrollPaddingLeft),
      right +
        px(margin.scrollMarginRight) +
        px(style.scrollPaddingRight) -
        x -
        box.clientWidth,
    )
  }
}

/** The same for what a plugin does by itself, while `isHeld` says so. */
export const holdPage = (view: Window, isHeld: () => boolean) => {
  const { Element, HTMLElement } = view as Window & typeof globalThis
  const { focus } = HTMLElement.prototype
  const { scrollIntoView } = Element.prototype
  HTMLElement.prototype.focus = function (options) {
    if (!isHeld()) return focus.call(this, options)
    focus.call(this, { ...options, preventScroll: true })
    if (!options?.preventScroll) bringInView(this)
  }
  Element.prototype.scrollIntoView = function (options) {
    if (!isHeld()) return scrollIntoView.call(this, options)
    bringInView(this)
  }
}
