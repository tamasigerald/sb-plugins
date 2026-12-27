/** A textarea gives every other line break as \n. */
export const linesOf = (value: string) => value.split(/[\n\u2028\u2029]/)

/**
 * Pastes a line without the line breaks around it, when it makes no other row.
 * The browser's own undo doesn't take away what React writes in a text, and only
 * this command writes there as the editor does. Says whether it was done.
 */
export const pasteLine = (into: HTMLTextAreaElement, pasted: string) => {
  const { value, selectionStart, selectionEnd } = into
  const isFilled = (line: string) => line.trim() !== ''
  const lines = linesOf(pasted.replace(/\r\n?/g, '\n'))
  const all = [
    value.slice(0, selectionStart),
    pasted,
    value.slice(selectionEnd),
  ]
  if (lines.length === 1 || linesOf(all.join('')).filter(isFilled).length > 1) {
    return false
  }
  // Not in every browser for tests, and it may go away one day.
  return (
    document.execCommand?.('insertText', false, lines.find(isFilled) ?? '') ??
    false
  )
}

/** The ID of a row's text in the page, which the plugin has for itself. */
export const elementIdOf = (rowId: number) => `text-${rowId}`

export const focusText = ({ id, at }: { id: number; at: number }) => {
  const text = document.getElementById(elementIdOf(id))
  if (!(text instanceof HTMLTextAreaElement)) return
  text.focus()
  text.setSelectionRange(at, at)
}
