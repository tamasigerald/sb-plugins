// The modal, open in the new page that Storyblok loads for it.
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'ui/lib/toast'
import { App } from '../src/app'
import { openStory, type Story } from './storyblok'

export const openModal = async ({ options, ...story }: Story = {}) => {
  const load = () => {
    cleanup()
    // Notices are outside React, and a new page has none.
    toast.dismiss()
    render(<App />)
  }
  const storyblok = openStory({
    options: { proxyUrl: 'demo', updates: 'off', ...options },
    load,
    ...story,
  })
  load()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button'))
  await screen.findByRole('main', { name: 'Bundle orders' })
  return { ...storyblok, user }
}
