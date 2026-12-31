// Marks what to press inside a modal. The plugins are on the same site as the
// page, so nothing in them has to know about it.
import { bringInView } from './in-view.ts'

/** The row of what to press, over what the plugin has for it. */
const ROW = { light: '#ebecee', dark: '#4f5059' }
/** The position of a row is a field, and its line is too light on that row. */
const FIELD = { 'background-color': '#ffffff', 'border-color': '#8f93a2' }
/** On that row, the usual colour of the focus is too dark. */
const LINE_IN_DARK = '#60b2ae'

let unmark = () => {}

export const unpoint = () => {
  unmark()
  unmark = () => {}
}

/** Puts styles on it, and says how to take them away. */
const paint = (one: HTMLElement, styles: Record<string, string>) => {
  for (const [name, value] of Object.entries(styles)) {
    one.style.setProperty(name, value)
  }
  return () => {
    for (const name of Object.keys(styles)) one.style.removeProperty(name)
  }
}

/** `over` is how much of its list stays in view over it, in px. */
export const point = (target: HTMLElement, over?: number) => {
  unpoint()
  const isDark = document.documentElement.classList.contains('dark')
  const row = target.closest('li')
  const line = {
    'outline-offset': '-2px',
    ...(isDark && { 'outline-color': LINE_IN_DARK }),
  }
  const undo = [paint(target, line)]
  if (row) {
    const color = isDark ? ROW.dark : ROW.light
    undo.push(
      paint(row, {
        'background-color': color,
        ...(isDark && { '--sb-focus': LINE_IN_DARK }),
      }),
    )
    const position = row.querySelector('input')
    if (position && !isDark) undo.push(paint(position, FIELD))
  }
  unmark = () => {
    for (const one of undo) one()
  }
  // With the focus, an image shows the cross of the keyboard.
  if (target.role !== 'application') target.focus({ preventScroll: true })
  const seen = row ?? target
  const undoMargin = paint(seen, {
    'scroll-margin-block': over === undefined ? '12px' : '0',
  })
  // What to press in an image is on its floor, and a low modal shows half of it.
  bringInView(seen, over, target.role === 'application')
  undoMargin()
}
