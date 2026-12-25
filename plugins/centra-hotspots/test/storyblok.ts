// Storyblok's editor around the plugin, made with the SDK's own test container.
// That one always starts with no content and no options, so they are put here in
// what it sends. It also keeps the same page for the modal, and Storyblok doesn't.
import {
  isAssetModalChangeMessage,
  isMessageToContainer,
  isPluginLoadedMessage,
  isValueChangeMessage,
} from '@storyblok/field-plugin'
import { setupFieldPlugin } from '@storyblok/field-plugin/test'
import { vi } from 'vitest'

export type Story = {
  content?: unknown
  options?: Record<string, string>
  token?: string | null
  language?: string
  /** Shows the plugin from the start, as in the new page of a portal modal. */
  load?: () => void
}

export const openStory = ({
  content,
  options = {},
  token = 'preview-token',
  language = '',
  load = () => {},
}: Story = {}) => {
  // The container writes each height in the console.
  vi.spyOn(console, 'log').mockImplementation(() => {})
  setupFieldPlugin()
  const events: string[] = []
  const messages: object[] = []
  const saved: unknown[] = []
  let current = { content, options, token, language }
  let send = (_: object) => {}
  let last: { isModalOpen?: unknown } = {}
  let isPortal = false
  let isLoading = false
  let assetRequest: { uid: string; callbackId: string } | undefined

  const listen = window.addEventListener
  vi.stubGlobal(
    'addEventListener',
    (name: string, listener: (event: MessageEvent) => void) => {
      if (name !== 'message') return listen(name, listener as EventListener)
      send = (data) => {
        const { content: model, options, token, language } = current
        if ('isModalOpen' in data) {
          const { isModalOpen } = last
          last = data
          if ('action' in data && data.action === 'loaded') isLoading = false
          else if (isPortal && data.isModalOpen !== isModalOpen) {
            isLoading = true
            setTimeout(() => {
              window.dispatchEvent(new Event('pagehide'))
              load()
            })
          }
        }
        // The old page never hears that the modal changed.
        if (isLoading) return
        listener({
          origin: 'https://plugin-sandbox.storyblok.com',
          data: {
            ...data,
            model,
            token,
            language,
            schema: {
              field_type: 'centra-hotspots',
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
        if (isValueChangeMessage(message)) {
          current = { ...current, content: message.model }
          saved.push(message.model)
        }
        if (isPluginLoadedMessage(message))
          isPortal = message.enablePortalModal === true
        // The container answers at once, and without an asset. An editor takes a
        // while, and can close the selector: then Storyblok answers nothing.
        if (isAssetModalChangeMessage(message)) {
          assetRequest = message
          return
        }
      }
      post(message, origin)
    },
  })

  return {
    /** What the plugin told Storyblok: `loaded`, `toggleModal`, `update`… */
    events,
    /** The same, whole. */
    messages,
    /** Everything the plugin saved, the last one at the end. */
    saved,
    /** What the editor chooses in the asset selector that was opened last. */
    chooseAsset: (asset: { filename?: string } | null) => {
      if (!assetRequest) throw new Error('The asset selector isn’t open')
      const { uid, callbackId } = assetRequest
      const filename = asset?.filename ?? ''
      send({ action: 'asset-selected', uid, callbackId, filename, asset })
    },
    /** Its own "×", or a press outside: the plugin isn't told. */
    closeModal: () =>
      post(
        {
          action: 'plugin-changed',
          event: 'toggleModal',
          uid: 'test-uid',
          status: false,
        },
        '*',
      ),
    /** As when an installer changes the options, or another editor saves. */
    change: (changes: Partial<typeof current>) => {
      current = { ...current, ...changes }
      send({ ...last, action: 'state-changed', callbackId: undefined })
    },
  }
}
