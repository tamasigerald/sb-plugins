/**
 * What a story saves: a format number, and the texts in the editor's order. With
 * blockSaving, a list with errors is in `unsaved`, and `texts` is empty so that
 * Storyblok can refuse to save it. A store reads only `texts`.
 */
export type SavedTexts = { format: 1; texts: string[]; unsaved?: string[] }

/** What the plugin works with. Only one of the two has texts. */
export type SavedList = { texts: string[]; unsaved: string[] }

const FORMAT = 1

/** Why saved data can't be used: it isn't ours, or a newer version wrote it. */
export type SavedProblem = 'unreadable' | 'newer'

/** Storyblok gives nothing, or an empty text, for a field that was never saved. */
const isNothing = (content: unknown) =>
  content === undefined || content === null || content === ''

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((text) => typeof text === 'string')

/** Reads what the story has, and changes nothing there. */
export const readSavedTexts = (content: unknown): SavedList | SavedProblem => {
  if (isNothing(content)) return { texts: [], unsaved: [] }
  if (typeof content !== 'object' || !content || !('format' in content)) {
    return 'unreadable'
  }
  const { format } = content
  if (typeof format === 'number' && format > FORMAT) return 'newer'
  if (format !== FORMAT || !('texts' in content)) return 'unreadable'
  const { texts } = content
  const unsaved = 'unsaved' in content ? content.unsaved : []
  if (!isTexts(texts) || !isTexts(unsaved)) return 'unreadable'
  // The plugin never saves both, and to show one of them would lose the other.
  if (texts.length > 0 && unsaved.length > 0) return 'unreadable'
  return { texts, unsaved }
}

const clean = (texts: string[]) =>
  texts.map((text) => text.trim()).filter((text) => text !== '')

/** An empty row is only on the screen: a store never gets an empty text. */
export const toSave = ({ texts, unsaved }: SavedList): SavedTexts => {
  const kept = clean(unsaved)
  return {
    format: FORMAT,
    texts: clean(texts),
    ...(kept.length > 0 && { unsaved: kept }),
  }
}
