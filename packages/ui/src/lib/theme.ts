import { useInsertionEffect } from 'react'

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

/**
 * Before any layout effect: one that measures the new page would give it the
 * colours of the old theme, and its controls would then fade to the right ones.
 */
export const useEditorTheme = (isModalOpen: boolean) => {
  useInsertionEffect(() => {
    showTheme(isModalOpen ? 'modal' : 'field')
  }, [isModalOpen])
}
