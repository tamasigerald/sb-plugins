// The page of the modal, for the tests in a real browser. It saves in this page.
import { useState } from 'react'
import { FORMAT, type Look } from '../src/look'
import { Plugin } from '../src/plugin'

export type StoryProps = {
  look: Look
  options?: Record<string, string>
  onSave?: (look: Look) => void
}

export function Story({ look, options, onSave }: StoryProps) {
  const [content, setContent] = useState<unknown>({ format: FORMAT, ...look })
  const data = {
    content,
    isModalOpen: true,
    options: { proxyUrl: 'demo', updates: 'off', ...options },
    storyId: 1,
    storyLang: 'default',
    token: 'preview-token',
  }
  return (
    <Plugin
      data={data}
      actions={{
        setContent: async (next) => {
          onSave?.(next as Look)
          setContent(next)
          return { ...data, content: next } as never
        },
        setModalOpen: async () => data as never,
        requestUserContext: async () => undefined as never,
        selectAsset: () => new Promise(() => {}),
      }}
    />
  )
}
