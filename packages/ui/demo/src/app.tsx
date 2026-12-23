import { useFieldPlugin } from '@storyblok/field-plugin/react'
import { useState } from 'react'
import { Demo } from './demo'

function InStoryblok() {
  // Without the SDK's enablePortalModal: with it, Storyblok loads the plugin
  // again when the modal opens and closes, and the undo and the focus are lost.
  const { type, data, actions, error } = useFieldPlugin()
  if (type === 'error') return <p role="alert">{error.message}</p>
  if (type === 'loading') return null
  return (
    <Demo
      isModalOpen={data.isModalOpen}
      setModalOpen={actions.setModalOpen}
    />
  )
}

/** Outside Storyblok, such as on a phone: a column as wide as an editor's. */
export function Alone() {
  const [isModalOpen, setModalOpen] = useState(false)
  return (
    <div className={isModalOpen ? undefined : 'mx-auto max-w-[450px] p-5'}>
      <Demo
        isModalOpen={isModalOpen}
        setModalOpen={setModalOpen}
      />
    </div>
  )
}

export function App() {
  return window.parent === window ? <Alone /> : <InStoryblok />
}
