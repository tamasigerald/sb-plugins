import { screen } from '@testing-library/react'
import { act } from 'react'
import { expect, it, vi } from 'vitest'
import { mount } from '#lib/mount'
import { leave, leavePlace } from '#lib/previous-page'

it('removes the stylesheet that Storyblok adds, and keeps the plugin’s own', async () => {
  document.head.innerHTML = '<style id="own"></style>'
  document.body.innerHTML = '<link rel="stylesheet" href="old.css" />'
  await act(async () => mount(<p>The plugin</p>))

  expect(screen.getByText('The plugin')).toBeInTheDocument()
  expect(document.querySelector('link')).toBeNull()
  expect(document.querySelector('#own')).not.toBeNull()
  // A screen reader follows it only when it was there before its first text.
  expect(document.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement()
})

it('starts as the modal when it was opening, before Storyblok says so', async () => {
  history.replaceState(null, '', '/?uid=orders&theme=dark')
  leavePlace('opening')
  leave('height', 102)
  await act(async () => mount(<p>The modal</p>))
  expect(document.documentElement.className).toBe('dark')
  expect(document.body.style.height).toBe('102px')

  leavePlace('modal')
  await act(async () => mount(<p>The field</p>))
  expect(document.documentElement).toHaveClass('dark', 'in-field')
  expect(document.body.style.height).toBe('')
  sessionStorage.clear()
  history.replaceState(null, '', '/')
})

it('keeps an Escape that was already used from Storyblok’s SDK', async () => {
  await act(async () =>
    mount(
      <input
        aria-label="Uses it"
        onKeyDown={(event) => event.preventDefault()}
      />,
    ),
  )
  // The SDK listens like this, after the plugin is mounted.
  const closeModal = vi.fn()
  document.addEventListener('keydown', closeModal)
  const press = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )

  press(screen.getByRole('textbox', { name: 'Uses it' }))
  expect(closeModal).not.toHaveBeenCalled()
  press(document.body)
  expect(closeModal).toHaveBeenCalledOnce()
  document.removeEventListener('keydown', closeModal)
})
