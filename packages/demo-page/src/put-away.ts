// How the card of the tasks goes away on a phone: down, behind the tabs. At the
// end it also follows a finger there, as the sheet does.
import { FLICK, giveLess, PRESS, trackSpeed } from './speed.ts'

/** The part of its height that a slow finger has to move it. */
const ENOUGH = 0.25
/** Its shadow is over its top, in px. */
const SHADOW = 24

const move = (card: HTMLElement, y: number) => {
  card.style.transform = y ? `translateY(${y}px)` : ''
}

/** Moves it out of the window, from where it is. */
export const slideOut = async (card: HTMLElement) => {
  card.inert = true
  move(card, card.offsetHeight + SHADOW)
  // None with reduced motion.
  await Promise.allSettled(card.getAnimations().map((one) => one.finished))
}

/** Puts it where the page has it, at once. */
export const putBack = (card: HTMLElement) => {
  card.inert = false
  move(card, 0)
}

/** `canDrag` says if it follows the finger now. */
export const followFinger = (
  card: HTMLElement,
  top: HTMLElement,
  canDrag: () => boolean,
  close: () => void,
) => {
  const speed = trackSpeed()
  let from: { y: number; at: number } | undefined
  let isPress = true

  const drop = (event: PointerEvent) => {
    if (!from) return
    const now = from.at + event.clientY - from.y
    from = undefined
    delete card.dataset.dragging
    if (isPress) return move(card, 0)
    const fast = speed.at(event)
    const isFar = now > card.offsetHeight * ENOUGH
    if (
      event.type === 'pointerup' &&
      (fast > FLICK || (isFar && fast > -FLICK))
    )
      return close()
    move(card, 0)
  }

  top.addEventListener('pointerdown', (event) => {
    // The last drag can end without its click, which would then be lost here.
    isPress = true
    if (!event.isPrimary || event.button > 0 || !canDrag()) return
    // It can be caught while it moves back.
    const at = new DOMMatrix(getComputedStyle(card).transform).m42
    card.dataset.dragging = ''
    move(card, at)
    from = { y: event.clientY, at }
    speed.start(event)
  })
  const follow = (event: PointerEvent) => {
    if (!from) return
    if (isPress) {
      const isLeaving = event.type === 'pointerleave'
      const isStill = Math.abs(event.clientY - from.y) < PRESS
      if (isStill && !isLeaving) return
      // Only now, because a press is for the step under the finger.
      top.setPointerCapture(event.pointerId)
      if (isStill) return
      isPress = false
    }
    const next = from.at + event.clientY - from.y
    move(card, next < 0 ? -giveLess(-next) : next)
    speed.add(event)
  }
  top.addEventListener('pointermove', follow)
  // A quick mouse leaves the line of the steps with its first move.
  top.addEventListener('pointerleave', follow)
  top.addEventListener('pointerup', drop)
  top.addEventListener('pointercancel', drop)
  // The end of a drag isn't a press on a step.
  top.addEventListener(
    'click',
    (event) => {
      if (event.detail > 0 && !isPress) event.stopPropagation()
      isPress = true
    },
    { capture: true },
  )
}
