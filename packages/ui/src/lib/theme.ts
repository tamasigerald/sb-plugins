/** Storyblok says which theme its editor has in the plugin's URL. */
const isEditorDark = () =>
  new URLSearchParams(location.search).get('theme')?.startsWith('dark') ?? false

/**
 * Both have the editor's theme, each with the background of what Storyblok puts
 * around it: the page of the field, or the dialog of the modal.
 */
export const showTheme = (place: 'field' | 'modal') => {
  const { classList } = document.documentElement
  classList.toggle('in-field', place === 'field')
  classList.toggle('dark', place === 'field' && isEditorDark())
}
