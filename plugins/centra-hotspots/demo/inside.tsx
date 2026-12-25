import { useState } from 'react'
import { FORMAT } from '../src/look'
import { Plugin } from '../src/plugin'
import { PROXY, serve } from './proxy'
import { stateOf } from './states'

const query = new URLSearchParams(location.search)
const state = stateOf(query.get('state'))
serve(state.proxy)

/** The plugin with its modal open. "Done" shows the field, which opens it again. */
export function Inside() {
  const [content, setContent] = useState<unknown>({
    format: FORMAT,
    ...state.look,
  })
  const [isModalOpen, setIsModalOpen] = useState(true)
  const data = {
    content,
    isModalOpen,
    options: { proxyUrl: PROXY, updates: 'off', ...state.options },
    storyId: 1,
    storyLang: 'default',
    token: 'invented',
  }
  return (
    <Plugin
      data={data}
      actions={{
        setContent: async (next) => {
          setContent(next)
          return { ...data, content: next } as never
        },
        setModalOpen: async (isOpen) => {
          setIsModalOpen(isOpen)
          return data as never
        },
        requestUserContext: async () => undefined as never,
        selectAsset: () => new Promise(() => {}),
      }}
    />
  )
}
