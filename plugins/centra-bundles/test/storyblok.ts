// Storyblok's editor around the plugin, made with the SDK's own test container.
// That one always starts with no content and no options, so they are put here in
// what it sends.
import { isMessageToContainer } from '@storyblok/field-plugin'
import { setupFieldPlugin } from '@storyblok/field-plugin/test'
import { vi } from 'vitest'

export type Story = {
  content?: unknown
  options?: Record<string, string>
  token?: string | null
}

export const openStory = ({
  content,
  options = {},
  token = 'preview-token',
}: Story = {}) => {
  // The container writes each height in the console.
  vi.spyOn(console, 'log').mockImplementation(() => {})
  setupFieldPlugin()
  const events: string[] = []
  const messages: object[] = []
  let current = { content, options, token }
  let send = (_: object) => {}
  let last: object = {}

  const listen = window.addEventListener
  vi.stubGlobal(
    'addEventListener',
    (name: string, listener: (event: MessageEvent) => void) => {
      if (name !== 'message') return listen(name, listener as EventListener)
      send = (data) => {
        const { content: model, options, token } = current
        if ('isModalOpen' in data) last = data
        listener({
          origin: 'https://plugin-sandbox.storyblok.com',
          data: {
            ...data,
            model,
            token,
            schema: {
              field_type: 'centra-bundles',
              options: Object.entries(options).map(([name, value]) => ({
                name,
                value,
              })),
            },
          },
        } as MessageEvent)
      }
      // The container's own listener, which only has to know where to send.
      return listen(name, (({ data }: MessageEvent) =>
        send(data)) as EventListener)
    },
  )
  const post = window.parent.postMessage.bind(window.parent)
  vi.stubGlobal('parent', {
    postMessage: (message: unknown, origin: string) => {
      if (isMessageToContainer(message)) {
        events.push(message.event)
        messages.push(message)
      }
      post(message, origin)
    },
  })

  return {
    /** What the plugin told Storyblok: `loaded`, `toggleModal`, `update`… */
    events,
    /** The same, whole. */
    messages,
    /** As when an installer changes the options, or another editor saves. */
    change: (changes: Partial<typeof current>) => {
      current = { ...current, ...changes }
      send({ ...last, action: 'state-changed', callbackId: undefined })
    },
  }
}
