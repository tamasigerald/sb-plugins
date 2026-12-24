/** What a story saves: a format number, and the texts in the editor's order. */
export type SavedTexts = { format: 1; texts: string[] }

const FORMAT = 1

/** Why saved data can't be used: it isn't ours, or a newer version wrote it. */
export type SavedProblem = 'unreadable' | 'newer'

/**
 * What blockSaving saves while a row has an error, so that Storyblok takes the
 * field as empty. Its documentation doesn't say what is empty for a plugin. In a
 * real space, on 2026-12-24, a required field with this could not be saved.
 */
export const EMPTY = ''

/** Storyblok gives nothing, or an empty text, for a field that was never saved. */
const isNothing = (content: unknown) =>
  content === undefined ||
  content === null ||
  content === '' ||
  content === EMPTY

/** Reads what the story has, and changes nothing there. */
export const readSavedTexts = (content: unknown): string[] | SavedProblem => {
  if (isNothing(content)) return []
  if (typeof content !== 'object' || !content || !('format' in content)) {
    return 'unreadable'
  }
  const { format } = content
  if (typeof format === 'number' && format > FORMAT) return 'newer'
  if (format !== FORMAT || !('texts' in content)) return 'unreadable'
  const { texts } = content
  const isList =
    Array.isArray(texts) && texts.every((text) => typeof text === 'string')
  return isList ? texts : 'unreadable'
}

/** An empty row is only on the screen: a store never gets an empty text. */
export const toSave = (texts: string[]): SavedTexts => ({
  format: FORMAT,
  texts: texts.map((text) => text.trim()).filter((text) => text !== ''),
})
