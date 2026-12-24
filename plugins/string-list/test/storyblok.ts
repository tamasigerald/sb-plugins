// Storyblok's editor around the plugin, made with the SDK's own test container.
// That one always starts with no content and no options, so they are put here in
// what it sends.
import {
  type isStateMessage,
  isValueChangeMessage,
} from '@storyblok/field-plugin'
import { setupFieldPlugin } from '@storyblok/field-plugin/test'
import { vi } from 'vitest'

export type Story = { content?: unknown; options?: Record<string, string> }
type State = Parameters<typeof isStateMessage>[0] & object

export const openStory = ({ content, options = {} }: Story = {}) => {
  // The container writes each height in the console.
  vi.spyOn(console, 'log').mockImplementation(() => {})
  setupFieldPlugin()
  const saved: unknown[] = []
  let model = content
  let written = options
  const schemaOf = () => ({
    field_type: 'string-list',
    options: Object.entries(written).map(([name, value]) => ({ name, value })),
  })
  let last: State = {}
  let held: State[] | undefined
  let deliver = (_: State) => {}

  const listen = window.addEventListener
  vi.stubGlobal(
    'addEventListener',
    (name: string, listener: (event: MessageEvent) => void) => {
      if (name !== 'message') return listen(name, listener as EventListener)
      deliver = (data) =>
        listener({
          origin: 'https://plugin-sandbox.storyblok.com',
          data,
        } as MessageEvent)
      // The container's own listener, which only has to know where to send.
      return listen(name, (({ data }: MessageEvent) => {
        const message = {
          ...data,
          model,
          schema: schemaOf(),
        }
        if ('isModalOpen' in data) last = message
        if (held) held.push(message)
        else deliver(message)
      }) as EventListener)
    },
  )
  const post = window.parent.postMessage.bind(window.parent)
  vi.stubGlobal('parent', {
    postMessage: (message: unknown, origin: string) => {
      if (isValueChangeMessage(message)) {
        model = message.model
        saved.push(model)
      }
      post(message, origin)
    },
  })

  return {
    /** Everything the plugin saved, the last one at the end. */
    saved,
    /** As when Storyblok shows an older version, or another language. */
    change: (next: unknown, language = 'default') => {
      model = next
      deliver({
        ...last,
        model,
        schema: schemaOf(),
        language,
        action: 'state-changed',
        callbackId: undefined,
      })
    },
    /** As when someone changes the field's settings while the story is open. */
    changeOptions: (next: Record<string, string>) => {
      written = next
      deliver({
        ...last,
        model,
        schema: schemaOf(),
        action: 'state-changed',
        callbackId: undefined,
      })
    },
    /** As when Storyblok is slow: its answers wait until `release`. */
    hold: () => {
      held = []
    },
    /** The first answers that wait, at once. Without a number, all of them. */
    release: (count = Number.POSITIVE_INFINITY) => {
      const answers = held?.splice(0, count) ?? []
      if (count === Number.POSITIVE_INFINITY) held = undefined
      for (const message of answers) deliver(message)
    },
  }
}
