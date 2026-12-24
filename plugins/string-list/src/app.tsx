import { useFieldPlugin } from '@storyblok/field-plugin/react'
import { Plugin, PluginFrame } from './plugin'

/** Connects the plugin to Storyblok. */
export function App() {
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
  if (type === 'loading') return <PluginFrame />
  return (
    <Plugin
      data={data}
      actions={actions}
    />
  )
}
