// The plugin in a story, in a new page each time that Storyblok loads it.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'ui/lib/toast'
import { expect } from 'vitest'
import { App } from '../src/app'
import { PROXY } from './network'
import { openStory, type Story } from './storyblok'

export const TABLE = {
  id: 9,
  filename: 'https://a.storyblok.com/f/1001/1200x800/abc/table.jpg',
}
export const CHAIR = {
  id: 10,
  filename: 'https://a.storyblok.com/f/1001/800x1000/abc/chair.png',
}
/** What the asset selector gives of an image, which is more than what is saved. */
export const assetOf = (image: { id: number; filename: string }) => ({
  ...image,
  fieldtype: 'asset',
  name: '',
  title: '',
  alt: 'Invented',
  copyright: '',
  focus: '',
})

/** The one of #7: the first product is in both points, and the third in none. */
export const LOOK = {
  format: 1,
  view: 'points',
  image: TABLE,
  products: [{ id: 101 }, { id: 102 }, { id: 501 }],
  points: [
    { x: 24.5, y: 61, products: [102, 101] },
    { x: 70, y: 40, products: [101] },
  ],
}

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
  return {
    ...storyblok,
    user: userEvent.setup(),
    /** The SDK gives the asset in a promise. */
    choose: (asset: Parameters<typeof storyblok.chooseAsset>[0]) =>
      act(async () => storyblok.chooseAsset(asset)),
  }
}

export const button = (name: string | RegExp) =>
  screen.getByRole('button', { name })
export const noButton = (name: string | RegExp) =>
  expect(screen.queryByRole('button', { name })).toBeNull()
export const image = () => screen.getByRole('img')
/** What a screen reader hears of each point, which is on the image. */
export const points = () =>
  screen
    .queryAllByRole('listitem')
    .filter(({ dataset }) => dataset.slot === 'point')
    .map(({ textContent }) => textContent)
export const heard = (says: string | RegExp) =>
  waitFor(() =>
    expect(document.querySelector('#announcements')?.textContent ?? '').toMatch(
      says,
    ),
  )
export const wait = (time = 50) =>
  act(() => new Promise((resolve) => setTimeout(resolve, time)))
