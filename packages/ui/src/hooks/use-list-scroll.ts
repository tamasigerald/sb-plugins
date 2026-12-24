import { type RefObject, useRef } from 'react'

/** What scrolls in a `ListPane`: the pane, or what is under its search. */
const scrollersOf = (pane: HTMLElement | null) =>
  pane
    ? [pane, ...pane.querySelectorAll<HTMLElement>('[data-slot=list-scroller]')]
    : []

/**
 * Where a list was before something took its place, because a hidden one can
 * forget it. The ref is the one of its `ListPane`.
 */
export const useListScroll = (pane: RefObject<HTMLElement | null>) => {
  const left = useRef<number[]>([])
  return {
    /** Before the list is hidden. */
    keep: () => {
      left.current = scrollersOf(pane.current).map((one) => one.scrollTop)
    },
    /** Once the list is there again. */
    restore: () => {
      for (const [index, one] of scrollersOf(pane.current).entries()) {
        one.scrollTop = left.current[index] ?? 0
      }
    },
    /** For another list, which starts at its top, also when it is hidden. */
    reset: () => {
      left.current = []
      for (const one of scrollersOf(pane.current)) one.scrollTop = 0
    },
  }
}
