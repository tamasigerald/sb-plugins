// The two sides of the column: the fields of the story, and the store that a
// shopper sees. They work without the store's script, which comes after the page.
import { IN_STORE } from './plugins.ts'
import { slide } from './slide.ts'
import { openId } from './story.ts'

type Side = 'story' | 'store'

const root = document.documentElement
const tabs = [...document.querySelectorAll<HTMLElement>('.sides [role="tab"]')]
const mark = document.querySelector<HTMLElement>('.is-changed')
const nothingOpen = document.querySelector('.nothing-open')
const store = document.querySelector<HTMLElement>('.store-parts')

const stillness = matchMedia('(prefers-reduced-motion: reduce)')

const HOW_TO_OPEN = {
  story: 'Press a field to open it here.',
  store: 'Press the name of a plugin in the store to open it here.',
}

/** What changed while the fields were shown. The store opens at it. */
let changed: string | undefined
/** The store has been opened at the modal that is open now. */
let isOpenSeen = false
const scrolled = { story: 0, store: 0 }

export const shownSide = (): Side =>
  root.dataset.side === 'store' ? 'store' : 'story'

export const shownTab = () => tabs.find((tab) => tab.ariaSelected === 'true')

const partOf = (id: string | undefined) =>
  id ? document.getElementById(`part-${id}`) : null

const setChanged = (id: string | undefined) => {
  changed = id
  mark?.toggleAttribute('hidden', !id)
}

export const showSide = (side: Side) => {
  const before = shownSide()
  if (side === before) return
  scrolled[before] = scrollY
  root.dataset.side = side
  for (const tab of tabs) {
    const isShown = tab.getAttribute('aria-controls') === side
    tab.setAttribute('aria-selected', `${isShown}`)
    tab.tabIndex = isShown ? 0 : -1
  }
  if (nothingOpen) nothingOpen.textContent = HOW_TO_OPEN[side]
  scrollTo({ top: scrolled[side], behavior: 'instant' })
  if (side === 'story') return
  const part = partOf(changed ?? (isOpenSeen ? undefined : openId()))
  part?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  isOpenSeen = true
  setChanged(undefined)
}

/** The story of a plugin has another value. */
export const noteChange = (id: string) => {
  if (!IN_STORE.includes(id)) return
  if (shownSide() === 'story') return setChanged(id)
  // Once the store has drawn it.
  requestAnimationFrame(() =>
    partOf(id)?.scrollIntoView({
      block: 'nearest',
      behavior: stillness.matches ? 'instant' : 'smooth',
    }),
  )
}

/** Another modal is open. */
export const noteOpen = () => {
  isOpenSeen = shownSide() === 'store'
}

/** What opens the modal of a plugin from the store, or the tab without it. */
export const openerInStore = (id: string) =>
  partOf(id)?.querySelector<HTMLElement>('.edit') ?? shownTab()

const sayProblem = () => {
  const problem = document.createElement('p')
  problem.className = 'nothing is-problem'
  problem.role = 'alert'
  const icon = document.querySelector('template')?.content.cloneNode(true)
  problem.append(
    icon ?? '',
    'The store didn’t load. Reload the page to try again.',
  )
  store?.replaceChildren(problem)
}

let isAsked = false
const loadStore = async (edit: (id: string) => void) => {
  if (isAsked || !store) return
  isAsked = true
  try {
    const { startStore } = await import('./store/start.tsx')
    await startStore(store, edit)
  } catch {
    sayProblem()
  }
}

/** The tab that a key goes to, of the two that there are. */
const tabOfKey = (key: string, tab: HTMLElement) => {
  if (key === 'Home') return tabs.at(0)
  if (key === 'End') return tabs.at(-1)
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    return tabs.find((one) => one !== tab)
  }
}

/** `edit` opens the modal of a plugin, or goes to it. */
export const startSides = (edit: (id: string) => void) => {
  for (const tab of tabs) {
    tab.addEventListener('keydown', (event) => {
      const next = tabOfKey(event.key, tab)
      if (!next) return
      // Home and End don't scroll the page too.
      event.preventDefault()
      next.click()
      next.focus({ preventScroll: true })
    })
    tab.addEventListener('click', ({ detail }) => {
      loadStore(edit)
      const side = tab.getAttribute('aria-controls') as Side
      const show = () => showSide(side)
      // The keyboard goes there at once.
      if (detail === 0 || side === shownSide()) return show()
      slide(side === 'store' ? 'on' : 'back', show)
    })
  }
  if (nothingOpen) nothingOpen.textContent = HOW_TO_OPEN[shownSide()]
  // Where it is seen from the start, at once. Otherwise it waits for the plugins,
  // which the page opens with.
  if (shownSide() === 'store') loadStore(edit)
  else addEventListener('load', () => loadStore(edit))
}
