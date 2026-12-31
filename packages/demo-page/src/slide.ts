// The two sides of the column are next to each other, and it goes from one to the
// other. Where the browser can't, or with reduced motion, it is at once.
const root = document.documentElement
const stillness = matchMedia('(prefers-reduced-motion: reduce)')

let turn = 0

/** `change` changes the page. It waits for a picture of how the page was. */
export const slide = (way: 'on' | 'back', change: () => void) => {
  if (!document.startViewTransition || stillness.matches) return change()
  turn += 1
  const own = turn
  root.dataset.way = way
  const { finished, ready } = document.startViewTransition(change)
  // Another one came before it started. Its change is made anyway.
  ready.catch(() => {})
  finished.finally(() => {
    if (own === turn) delete root.dataset.way
  })
}
