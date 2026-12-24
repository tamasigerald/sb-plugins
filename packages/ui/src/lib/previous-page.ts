/**
 * What a page of the plugin leaves to the next one.
 *
 * Storyblok loads the plugin again when its modal opens and when it closes, with
 * the same URL. So the new page doesn't know what the editor just did, and has
 * nothing of what the other page knew. The tab's storage has both, for each
 * field. ADR 8 explains it.
 *
 * Every plugin of the space shares that storage, so what is read here can be
 * anything, and nothing secret is written. Where the browser denies it, there is
 * no previous page.
 */

type Place = 'field' | 'opening' | 'modal'

/** Longer than any reload. After this, the page before is another visit. */
const LONGEST_RELOAD = 30_000

const PLACE = 'place'

const keyOf = (name: string) => {
  const uid = new URLSearchParams(location.search).get('uid')
  return `sb-plugins${location.pathname}?uid=${uid}/${name}`
}

const read = (name: string): unknown => {
  try {
    return JSON.parse(sessionStorage.getItem(keyOf(name)) ?? 'null')
  } catch {
    return undefined
  }
}

/** Write it at each change: "×" closes the modal without telling the plugin. */
export const leave = (name: string, value: unknown) => {
  try {
    sessionStorage.setItem(keyOf(name), JSON.stringify(value ?? null))
  } catch {
    // The next page starts as if it were the first one.
  }
}

/** Also when the page goes away, so that the next one knows how old it is. */
export const leavePlace = (place: Place) =>
  leave(PLACE, { place, at: Date.now() })

/**
 * The page that Storyblok has just replaced with this one, if any: the field when
 * the modal was opening, or the modal. Ask it before the first `leavePlace`.
 */
export const previousPage = () => {
  const { place, at } = Object(read(PLACE))
  // "field" is one that wasn't replaced: the editor went somewhere else.
  if (place !== 'opening' && place !== 'modal') return undefined
  const age = Date.now() - at
  if (!(age >= 0 && age < LONGEST_RELOAD)) return undefined
  return { place, age } as const
}

/** What the previous page left with this name. Check it before you use it. */
export const leftByPrevious = (name: string) =>
  previousPage() ? read(name) : undefined

/** Known before Storyblok says it, so that the first render is already right. */
export const isModalExpected = () => previousPage()?.place === 'opening'

const HEIGHT = 'height'

export const leaveFieldHeight = () => leave(HEIGHT, document.body.clientHeight)

/** The height of the field before the modal opened. */
export const previousFieldHeight = () => {
  const height = leftByPrevious(HEIGHT)
  return Number.isInteger(height) && Number(height) > 0 && Number(height) < 5000
    ? Number(height)
    : undefined
}

/** The height of the field in DESIGN.md, which `components/field-button.tsx` has. */
const USUAL_HEIGHT = 86

/**
 * Storyblok gives the field the last height that the plugin said, also while it
 * loads again. In the modal, the page keeps the height of the field, and what is
 * inside goes over it. Otherwise the field would come back as high as the modal,
 * and move the fields under it twice.
 */
export const holdFieldHeight = (isModalOpen: boolean) => {
  const height = previousFieldHeight() ?? USUAL_HEIGHT
  document.body.style.height = isModalOpen ? `${height}px` : ''
}
