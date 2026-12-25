// The plugin in a story, in a new page each time that Storyblok loads it.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ItemType } from 'ui/lib/item-types'
import { toast } from 'ui/lib/toast'
import { expect } from 'vitest'
import { App } from '../src/app'
import { PROXY } from './network'
import { openStory, type Story } from './storyblok'

export const saveOf = (type: ItemType, ...items: (number | object)[]) => ({
  format: 1,
  type,
  items: items.map((item) => (typeof item === 'number' ? { id: item } : item)),
})

export const open = ({ options, ...story }: Story = {}) => {
  const load = () => {
    cleanup()
    // Notices are outside React, and a new page has none.
    toast.dismiss()
    render(<App />)
  }
  const storyblok = openStory({
    options: { proxyUrl: PROXY, updates: 'off', ...options },
    load,
    ...story,
  })
  load()
  return { ...storyblok, user: userEvent.setup() }
}

const isHeader = (button: HTMLElement) =>
  button.closest('[data-slot=field]') !== null
/** What opens the picker. */
export const header = () => {
  const found = screen.getAllByRole('button').find(isHeader)
  if (!found) throw new Error('Nothing opens the picker')
  return found
}
/** Without the notices, which are a list too. */
export const rows = () =>
  screen
    .queryAllByRole('listitem')
    .filter((item) => item.dataset.slot === 'sortable-item')
/** The mark is in two places, and the width of the field shows one of them. */
export const shown = () =>
  rows().map(({ textContent }) =>
    textContent
      ?.replace(/(Missing in Centra)(.*)\1/, '$1$2')
      .replaceAll('\u00a0', ' '),
  )
export const row = (position: number) => {
  const found = rows()[position - 1]
  if (!found) throw new Error(`There is no row ${position}`)
  return found
}
export const button = (name: string | RegExp) =>
  screen.getByRole('button', { name })
export const heard = (says: string | RegExp) =>
  waitFor(() =>
    expect(document.querySelector('#announcements')?.textContent ?? '').toMatch(
      says,
    ),
  )
export const wait = (time = 50) =>
  act(() => new Promise((resolve) => setTimeout(resolve, time)))
