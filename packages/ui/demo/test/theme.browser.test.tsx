import { afterEach, beforeEach, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { showTheme } from '#lib/theme'
import { Alone } from '../src/app'
import '../src/style.css'

/** The slots whose colour changes little by little, instead of at once. */
let fading: string[]
const note = ({ target, propertyName }: TransitionEvent) => {
  if (!propertyName.endsWith('color')) return
  const { slot } = (target as HTMLElement).dataset
  fading.push(`${slot ?? (target as HTMLElement).tagName} ${propertyName}`)
}

const { search } = location
const goTo = (query: string) =>
  history.replaceState(null, '', location.pathname + query)

beforeEach(async () => {
  await page.viewport(1232, 800)
  goTo('?theme=dark')
  fading = []
  document.addEventListener('transitionrun', note)
})
afterEach(() => {
  document.removeEventListener('transitionrun', note)
  goTo(search)
  showTheme('field')
})

const twoFrames = () =>
  new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)),
  )

/** With the keyboard, because a click leaves the mouse over a control. */
const press = async (name: string | RegExp) => {
  const button = page.getByRole('button', { name })
  await expect.element(button).toBeVisible()
  ;(button.element() as HTMLElement).focus()
  await twoFrames()
  fading = []
  await userEvent.keyboard('{Enter}')
}

it('opens and closes the modal in the dark theme, and no colour fades', async () => {
  const html = document.documentElement
  await render(<Alone />)
  // The mouse stays where the test file before this one left it, when both run
  // in the same tab. In the corner there is no control, also in the modal.
  await userEvent.hover(html, { position: { x: 1, y: 1 } })
  expect(html.classList.contains('dark')).toBe(true)

  await press(/custom orders/)
  await expect
    .element(page.getByRole('heading', { name: 'Bundle orders' }))
    .toBeVisible()
  await twoFrames()
  expect(html.classList.contains('dark')).toBe(true)
  const { backgroundColor } = getComputedStyle(page.getByRole('main').element())
  expect(backgroundColor).toBe('rgb(36, 36, 41)')
  expect(fading).toEqual([])

  await press('Done')
  await expect
    .element(page.getByRole('button', { name: /custom orders/ }))
    .toBeVisible()
  await twoFrames()
  expect(html.classList.contains('dark')).toBe(true)
  expect(fading).toEqual([])
})
