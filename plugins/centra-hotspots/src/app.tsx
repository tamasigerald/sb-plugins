import { useFieldPlugin } from '@storyblok/field-plugin/react'
import { FieldFrame } from 'ui/components/field-button'
import { isModalExpected, previousFieldHeight } from 'ui/lib/previous-page'
import { Plugin } from './plugin'

/** Connects the plugin to Storyblok. */
export function App() {
  // The portal puts the modal above Storyblok's interface. It also loads the
  // plugin again when the modal opens and closes, so nothing in memory survives.
  const { type, data, actions, error } = useFieldPlugin({
    enablePortalModal: true,
  })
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
  if (type === 'loading') {
    // In the modal, nothing until all of it can be shown.
    if (isModalExpected()) return null
    return <FieldFrame height={previousFieldHeight()} />
  }
  return (
    <Plugin
      data={data}
      actions={actions}
    />
  )
}
