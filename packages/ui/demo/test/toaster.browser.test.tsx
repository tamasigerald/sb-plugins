import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Toaster } from '#components/sonner'
import { toast } from '#lib/toast'
import '../src/style.css'

const button = (name: string) => page.getByRole('button', { name })
const notice = (text: string) => page.getByText(text, { exact: true })
const search = page.getByRole('textbox', { name: 'Search' })

const focus = (name: string) => (button(name).element() as HTMLElement).focus()

const PRESSES = [
  ['the mouse', (name: string) => button(name).click()],
  [
    'Enter',
    async (name: string) => {
      focus(name)
      await userEvent.keyboard('{Enter}')
    },
  ],
  [
    'space',
    async (name: string) => {
      focus(name)
      await userEvent.keyboard(' ')
    },
  ],
] as const

/** Long enough to go away only when the test says so. */
const show = async (text: string, options?: Parameters<typeof toast>[1]) => {
  toast(text, { id: text, duration: 60_000, ...options })
  await expect.element(notice(text)).toBeVisible()
}

const showUndo = () =>
  show('Removed', { action: { label: 'Undo', onClick() {} } })

const goesAway = (text: string) =>
  expect.element(notice(text)).not.toBeInTheDocument()

beforeEach(async () => {
  await render(
    <>
      <button type="button">Handle</button>
      <input aria-label="Search" />
      <Toaster closeButton />
    </>,
  )
  focus('Handle')
})
afterEach(() => {
  // The next `Toaster` would show the notices of this one.
  toast.dismiss()
})

describe.each(PRESSES)('a notice that is pressed with %s', (_, press) => {
  it('gives the focus back at once when it is the only one', async () => {
    await showUndo()
    await press('Undo')
    expect(document.activeElement).toBe(button('Handle').element())
    await goesAway('Removed')
    await expect.element(button('Handle')).toHaveFocus()
  })

  it.each(['Undo', 'Close toast'])(
    'gives it back at once with "%s" while another one stays',
    async (name) => {
      await show('Other', { closeButton: false })
      await showUndo()
      await press(name)
      // Before the notice has gone, and long before the other one goes.
      expect(document.activeElement).toBe(button('Handle').element())
      await goesAway('Removed')
      await expect.element(notice('Other')).toBeVisible()
      await expect.element(button('Handle')).toHaveFocus()
    },
  )

  it.each(['Undo', 'Close toast'])(
    'leaves it in the field that is used after "%s", when the last one goes',
    async (name) => {
      await show('Other', { closeButton: false })
      await showUndo()
      await press(name)
      await goesAway('Removed')
      await search.click()
      await userEvent.keyboard('red ')
      toast.dismiss('Other')
      await goesAway('Other')
      await userEvent.keyboard('chair')
      await expect.element(search).toHaveFocus()
      await expect.element(search).toHaveValue('red chair')
    },
  )
})

it.each([
  ['its action', () => focus('Undo')],
  ['the notice itself', () => notice('Removed').click()],
])(
  'gives back the focus of %s when the notice goes away by itself',
  async (_, takeFocus) => {
    await show('Other')
    await showUndo()
    await takeFocus()
    toast.dismiss('Removed')
    await goesAway('Removed')
    await expect.element(button('Handle')).toHaveFocus()
  },
)

it('keeps the focus in a notice while another one goes away', async () => {
  await show('Other')
  await showUndo()
  focus('Undo')
  toast.dismiss('Other')
  await goesAway('Other')
  await expect.element(button('Undo')).toHaveFocus()
})

it('keeps the focus in a notice whose action leaves it open', async () => {
  await show('Other')
  await show('Removed', {
    action: { label: 'Undo', onClick: (event) => event.preventDefault() },
  })
  await button('Undo').click()
  await expect.element(button('Undo')).toHaveFocus()
})
