import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { App } from '../src/app'
import { type Conversions, readSavedOrders } from '../src/saved-orders'
import { PROXY, serve } from './network'
import { openStory } from './storyblok'

// Format 1 is the first one, so an older format and its conversion are invented.
vi.mock('../src/saved-orders', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/saved-orders')>()
  const conversions: Conversions = {
    0: (older) => ({
      format: 1,
      bundles: (older as { ids: number[] }).ids.map((id) => ({
        id,
        sections: [],
      })),
    }),
  }
  return {
    ...original,
    readSavedOrders: vi.fn((content: unknown) =>
      original.readSavedOrders(content, conversions),
    ),
  }
})

it('converts older data when the field opens, and saves nothing until something changes', async () => {
  const network = serve()
  const content = { format: 0, ids: [501, 502] }
  const before = structuredClone(content)
  const load = () => {
    cleanup()
    render(<App />)
  }
  const { events, change } = openStory({
    content,
    load,
    options: { proxyUrl: PROXY, updates: 'off' },
  })
  load()
  const user = userEvent.setup()

  // Converted in the first render, before the proxy answers.
  expect(screen.getByRole('button')).toHaveAccessibleName(/^2 custom orders/)
  expect(readSavedOrders).toHaveLastReturnedWith({
    format: 1,
    bundles: [
      { id: 501, sections: [] },
      { id: 502, sections: [] },
    ],
  })
  await waitFor(() => expect(network.asked).toHaveLength(2))

  await user.click(screen.getByRole('button'))
  await user.click(await screen.findByRole('button', { name: 'Done' }))
  await screen.findByRole('button', { name: /^2 custom orders/ })
  // Another editor saves, still with the older version of the plugin.
  change({ content: { format: 0, ids: [501] } })
  await waitFor(() =>
    expect(screen.getByRole('button')).toHaveAccessibleName(/^1 custom order /),
  )
  expect(events).toContain('toggleModal')
  expect(events).not.toContain('update')
  expect(content).toEqual(before)
})
