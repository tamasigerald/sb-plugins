import { useFieldPlugin } from '@storyblok/field-plugin/react'
import { FieldFrame } from './field'
import { Plugin } from './plugin'

/** Connects the plugin to Storyblok. */
export function App() {
  // Without the SDK's enablePortalModal: with it, Storyblok loads the plugin
  // again when the modal opens and closes, and the undo and the focus are lost.
  const { type, data, actions, error } = useFieldPlugin()
  if (type === 'error') {
    return (
      <p
        role="alert"
        className="p-4 text-pretty"
      >
        {error.message}
      </p>
    )
  }
  if (type === 'loading') return <FieldFrame />
  return (
    <Plugin
      data={data}
      actions={actions}
    />
  )
}
