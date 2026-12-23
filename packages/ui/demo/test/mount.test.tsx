import { screen } from '@testing-library/react'
import { act } from 'react'
import { expect, it, vi } from 'vitest'
import { mount } from '#lib/mount'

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
