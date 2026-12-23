import { useLayoutEffect } from 'react'

/** Storyblok says which theme its editor has in the plugin's URL. */
const isEditorDark = () =>
  new URLSearchParams(location.search).get('theme')?.startsWith('dark') ?? false

/**
 * The field has the editor's theme and background. The modal is always light:
 * Storyblok puts it in a white frame, also in its dark theme.
 */
export const showTheme = (place: 'field' | 'modal') => {
  const { classList } = document.documentElement
  classList.toggle('in-field', place === 'field')
  classList.toggle('dark', place === 'field' && isEditorDark())
}

/** Before the browser paints, so the modal never shows the field's colours. */
export const useEditorTheme = (isModalOpen: boolean) => {
  useLayoutEffect(() => {
    showTheme(isModalOpen ? 'modal' : 'field')
  }, [isModalOpen])
}
