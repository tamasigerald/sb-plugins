// In one column, the modal is in a sheet over the page, so that what it changes
// is seen over it. It follows the finger, and stops at two heights.

/** Where its top is when it is high, as a part of the window. */
const HIGH = 0.08

/** In px per ms. A faster finger sends it on in its direction. */
const FLICK = 0.5

/** The speed at the end is the one of these last ms. */
const LATEST = 80

/** Under these px, it is a press. */
const PRESS = 6

const root = document.documentElement
const sheet = document.querySelector<HTMLElement>('.sheet')
const grip = sheet?.querySelector<HTMLElement>('.grip')

/** Undefined while it is closed. */
let top: number | undefined
let close = () => {}

/** What a row that is dragged over another one needs of it, in px. */
const LEAST = 290

/** A low window needs more of it, and a phone on its side almost all. */
const usual = () => {
  if (innerHeight >= 700) return 0.42
  return Math.max(0.16, Math.min(0.26, 1 - LEAST / innerHeight))
}

/** Inline, because a variable would change the styles of the whole modal. */
const move = (y: number) => {
  if (sheet) sheet.style.transform = `translateY(${y}px)`
}

const setHeight = (part: number) => {
  if (sheet) sheet.style.height = `${innerHeight * (1 - part)}px`
}

const place = (part: number | undefined) => {
  if (!sheet) return
  const before = top
  top = part
  sheet.inert = part === undefined
  root.toggleAttribute('data-sheet', part !== undefined)
  if (part === undefined) return move(innerHeight)
  root.style.setProperty('--sheet', `${innerHeight * (1 - part)}px`)
  if (grip) {
    grip.ariaLabel = `Make the editor ${part === HIGH ? 'lower' : 'higher'}`
  }
  move(innerHeight * part)
  // A lower one keeps its height until it is there, so that no gap is seen.
  if (before === undefined || part <= before) setHeight(part)
}

export const putInSheet = (box: HTMLElement) => {
  if (box.parentElement !== sheet) sheet?.append(box)
}

/** Shows the modal of a plugin, or none. */
export const showSheet = (id: string | undefined) => {
  if (!id) return place(undefined)
  if (top === undefined) place(usual())
  // The last one is there while the sheet goes away.
  for (const box of sheet?.querySelectorAll<HTMLElement>('.modal') ?? []) {
    box.toggleAttribute('data-shown', box.dataset.plugin === id)
  }
}

type Point = { y: number; time: number }
let from: { y: number; top: number } | undefined
let latest: Point[] = []
let isPress = true

const topOf = ({ clientY }: PointerEvent) =>
  from ? from.top + clientY - from.y : 0

const grab = (event: PointerEvent) => {
  if (!sheet || !grip || !event.isPrimary || event.button > 0) return
  grip.setPointerCapture(event.pointerId)
  // It can be caught while it moves.
  const now = new DOMMatrix(getComputedStyle(sheet).transform).m42
  sheet.dataset.dragging = ''
  move(now)
  setHeight(HIGH)
  from = { y: event.clientY, top: now }
  latest = [{ y: event.clientY, time: event.timeStamp }]
  isPress = true
}

const drag = (event: PointerEvent) => {
  if (!from) return
  if (Math.abs(event.clientY - from.y) >= PRESS) isPress = false
  const next = topOf(event)
  // Over its end it gives less and less.
  const over = innerHeight * HIGH - next
  move(over > 0 ? innerHeight * HIGH - over / (1.5 + over / 20) : next)
  const recent = latest.filter(({ time }) => event.timeStamp - time < LATEST)
  latest = [
    // On a slow phone they come far apart, and a speed needs two of them.
    ...(recent.length ? recent : latest.slice(-1)),
    { y: event.clientY, time: event.timeStamp },
  ]
}

/** In px per ms, down. A finger that stopped before it left has none. */
const speedAt = ({ clientY, timeStamp }: PointerEvent) => {
  const [first] = latest
  const last = latest.at(-1)
  if (!first || !last || timeStamp - last.time > LATEST) return 0
  return (clientY - first.y) / Math.max(timeStamp - first.time, 1)
}

const drop = (event: PointerEvent) => {
  if (!from || !sheet) return
  const now = topOf(event) / innerHeight
  from = undefined
  delete sheet.dataset.dragging
  // The click says what happens.
  if (isPress) return place(top)
  const speed = event.type === 'pointercancel' ? 0 : speedAt(event)
  if (speed < -FLICK) return place(HIGH)
  if (speed > FLICK) return now < usual() ? place(usual()) : close()
  if (now > (usual() + 1) / 2) return close()
  place(now < (usual() + HIGH) / 2 ? HIGH : usual())
}

/** `itsClose` closes the modal that is in the sheet. */
export const startSheet = (itsClose: () => void) => {
  if (!sheet || !grip) return
  close = itsClose
  grip.addEventListener('pointerdown', grab)
  // A mouse would drag the picture that the store has under the handle.
  grip.addEventListener('mousedown', (event) => event.preventDefault())
  grip.addEventListener('pointermove', drag)
  grip.addEventListener('pointerup', drop)
  grip.addEventListener('pointercancel', drop)
  // Also with the keyboard.
  grip.addEventListener('click', ({ detail }) => {
    if (detail === 0 || isPress) place(top === HIGH ? usual() : HIGH)
  })
  // It is as high as what is seen of it, once it is there.
  sheet.addEventListener('transitionend', ({ target }) => {
    if (target === sheet && top !== undefined && !from) setHeight(top)
  })
  addEventListener('resize', () => {
    if (from) return
    place(top)
    if (top !== undefined) setHeight(top)
  })
  move(innerHeight)
}
