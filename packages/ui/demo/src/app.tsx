import { useFieldPlugin } from '@storyblok/field-plugin/react'
import { useState } from 'react'
import { useNewVersion } from '#hooks/use-new-version'
import { isModalExpected, previousFieldHeight } from '#lib/previous-page'
import { Demo } from './demo'

/** What a real plugin reads from its `package.json`. */
const PLUGIN = { plugin: 'centra-bundles', version: '0.1.0' }

type Loaded = Extract<ReturnType<typeof useFieldPlugin>, { type: 'loaded' }>

function Plugin({ data, actions }: Pick<Loaded, 'data' | 'actions'>) {
  const newVersion = useNewVersion({
    ...PLUGIN,
    updates: data.options.updates,
    storyId: data.storyId,
    requestUserContext: actions.requestUserContext,
  })
  return (
    <Demo
      version={PLUGIN.version}
      newVersion={newVersion}
      isModalOpen={data.isModalOpen}
      setModalOpen={actions.setModalOpen}
    />
  )
}

function InStoryblok() {
  // The portal puts the modal above Storyblok's interface. It also loads the
  // plugin again when the modal opens and closes, so nothing in memory survives.
  const { type, data, actions, error } = useFieldPlugin({
    enablePortalModal: true,
  })
  if (type === 'error') return <p role="alert">{error.message}</p>
  if (type === 'loading') {
    if (isModalExpected()) return null
    return <div style={{ height: previousFieldHeight() }} />
  }
  return (
    <Plugin
      data={data}
      actions={actions}
    />
  )
}

/** Outside Storyblok, such as on a phone: a column as wide as an editor's. */
export function Alone() {
  const [isModalOpen, setIsModalOpen] = useState(
    location.hash === '#components',
  )
  // In Storyblok the modal is a new page, which starts at its top. This one can
  // be scrolled, and the page of the modal can't be scrolled back.
  const setModalOpen = (isOpen: boolean) => {
    document.documentElement.scrollTop = 0
    setIsModalOpen(isOpen)
  }
  return (
    <div className={isModalOpen ? undefined : 'mx-auto max-w-[450px] p-5'}>
      <Demo
        version={PLUGIN.version}
        isModalOpen={isModalOpen}
        setModalOpen={setModalOpen}
      />
    </div>
  )
}

export function App() {
  return window.parent === window ? <Alone /> : <InStoryblok />
}
