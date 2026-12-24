// The page of the modal, for the tests in a real browser. It saves in this page.
import { useState } from 'react'
import { Plugin } from '../src/plugin'

export type StoryProps = {
  content?: unknown
  options?: Record<string, string>
}

export function Story({ content: first, options }: StoryProps) {
  const [content, setContent] = useState(first)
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
          setContent(next)
          return { ...data, content: next } as never
        },
        setModalOpen: async () => data as never,
        requestUserContext: async () => undefined as never,
      }}
    />
  )
}
