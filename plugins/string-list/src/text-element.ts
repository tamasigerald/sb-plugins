/** The ID of a row's text in the page, which the plugin has for itself. */
export const elementIdOf = (rowId: number) => `text-${rowId}`

export const focusText = ({ id, at }: { id: number; at: number }) => {
  const text = document.getElementById(elementIdOf(id))
  if (!(text instanceof HTMLTextAreaElement)) return
  text.focus()
  text.setSelectionRange(at, at)
}
