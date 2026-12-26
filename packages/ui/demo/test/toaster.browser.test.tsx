import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { Toaster } from '#components/sonner'
import { toast } from '#lib/toast'
import '../src/style.css'

const button = (name: string) => page.getByRole('button', { name })
const notice = (text: string) => page.getByText(text, { exact: true })
const search = page.getByRole('textbox', { name: 'Search' })

const focus = (name: string) => (button(name).element() as HTMLElement).focus()

/** A real finger, which Chrome's own tools can move. */
const tap = async (target: Element) => {
  // Presses nothing, and waits until a notice has slid to its place.
  await userEvent.click(target, { trial: true })
  const { x, y, width, height } = target.getBoundingClientRect()
  const touch = (type: 'touchStart' | 'touchEnd', touchPoints: object[]) =>
    cdp().send('Input.dispatchTouchEvent', { type, touchPoints } as never)
  await touch('touchStart', [{ x: x + width / 2, y: y + height / 2 }])
  await touch('touchEnd', [])
}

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

/** New in each test: Sonner can still be removing the notices of the last one. */
let test = 0
const idOf = (text: string) => `${text} ${test}`

/** Long enough to go away only when the test says so. */
const show = async (text: string, options?: Parameters<typeof toast>[1]) => {
  toast(text, { id: idOf(text), duration: 60_000, ...options })
  await expect.element(notice(text)).toBeVisible()
}

const showUndo = () =>
  show('Removed', { action: { label: 'Undo', onClick() {} } })

const goesAway = (text: string) =>
  expect.element(notice(text)).not.toBeInTheDocument()

beforeEach(async () => {
  test += 1
  await render(
    <>
      <button type="button">Handle</button>
      <input aria-label="Search" />
      <Toaster closeButton />
      <button type="button">After</button>
    </>,
  )
  focus('Handle')
})
afterEach(() => {
  // The next `Toaster` would show the notices of this one.
  toast.dismiss()
  vi.restoreAllMocks()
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
      toast.dismiss(idOf('Other'))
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
    toast.dismiss(idOf('Removed'))
    await goesAway('Removed')
    await expect.element(button('Handle')).toHaveFocus()
  },
)

it('has a button like any other one', async () => {
  await showUndo()
  const { height, paddingLeft, borderRadius } = getComputedStyle(
    button('Undo').element(),
  )
  expect([height, paddingLeft, borderRadius]).toEqual(['32px', '16px', '8px'])
})

it('gives the focus back when the notice is pressed while it goes away', async () => {
  await showUndo()
  toast.dismiss(idOf('Removed'))
  await expect
    .poll(() => document.querySelector('[data-removed=true]'))
    .not.toBeNull()
  focus('Undo')
  expect(document.activeElement).toBe(button('Handle').element())
  await goesAway('Removed')
  await expect.element(button('Handle')).toHaveFocus()
})

it('keeps the focus in a notice while another one goes away', async () => {
  await show('Other')
  await showUndo()
  focus('Undo')
  toast.dismiss(idOf('Other'))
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

describe.each([
  ['the mouse', (target: Element) => userEvent.click(target)],
  ['a finger', tap],
])('a field that is pressed with %s', (_, press) => {
  it('has the focus at once after the text of a notice is pressed', async () => {
    await showUndo()
    await press(notice('Removed').element())
    await expect
      .element(page.getByRole('listitem').filter({ hasText: 'Removed' }))
      .toHaveFocus()
    await press(search.element())
    await expect.element(search).toHaveFocus()
    await userEvent.keyboard('red chair')
    await expect.element(search).toHaveValue('red chair')
  })
})

it.each([
  ['Tab', '{Tab}', () => button('After')],
  ['Shift and Tab', '{Shift>}{Tab}{Tab}{Tab}{/Shift}', () => search],
])('lets %s take the focus out of a notice', async (_, keys, target) => {
  await showUndo()
  focus('Undo')
  await userEvent.keyboard(keys)
  await expect.element(target()).toHaveFocus()
})

it('leaves the focus where the action of a notice puts it', async () => {
  await show('Removed', {
    action: {
      label: 'Undo',
      onClick: () => (search.element() as HTMLElement).focus(),
    },
  })
  await button('Undo').click()
  await goesAway('Removed')
  await expect.element(search).toHaveFocus()
})

it('keeps the focus in a notice while the editor is in another window', async () => {
  await showUndo()
  focus('Undo')
  const undo = button('Undo').element()
  // What Chrome does with the focus of a window that is left and comes back.
  const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  undo.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  hasFocus.mockRestore()
  undo.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
  expect(document.activeElement).toBe(undo)

  await userEvent.keyboard('{Enter}')
  expect(document.activeElement).toBe(button('Handle').element())
})

it('gives the focus back to where it was last, not to where it was before', async () => {
  await show('Other')
  await showUndo()
  focus('Undo')
  await search.click()
  await notice('Removed').click()
  await button('Undo').click()
  await goesAway('Removed')
  await expect.element(search).toHaveFocus()
})

it('gives no focus back when nothing had it before the notice', async () => {
  await showUndo()
  focus('Undo')
  ;(button('Undo').element() as HTMLElement).blur()
  await button('Undo').click()
  await goesAway('Removed')
  expect(document.activeElement).toBe(document.body)
})
