/** The options of the plugin, as the README describes them. */
export type Options = {
  /** The most texts in the list. */
  maxRows?: number
  /** The most characters in a text. */
  maxLength?: number
  /** Whether Storyblok gets a list without texts while a row has an error. */
  blockSaving: boolean
  /** Whether space admins are told about new versions. */
  updates: boolean
}

const MOST = 10_000

const toLimit = (text: string) => {
  const limit = /^\d{1,5}$/.test(text) ? Number(text) : 0
  return limit >= 1 && limit <= MOST ? limit : undefined
}

/**
 * Storyblok checks nothing of what an installer writes. An option without text
 * is one that nobody filled in, because Storyblok adds the names by itself. A
 * wrong one doesn't stop the editor from writing.
 */
export const readOptions = (
  written: Record<string, string>,
): { options: Options; problem?: string } => {
  const problems: string[] = []

  const readLimit = (name: 'maxRows' | 'maxLength') => {
    const text = written[name]?.trim()
    if (!text) return undefined
    const limit = toLimit(text)
    if (limit === undefined) {
      problems.push(
        `The option ${name} is wrong, so there is no limit. Ask your developer to set it to a whole number from 1 to ${MOST}, or to leave it empty.`,
      )
    }
    return limit
  }

  const maxRows = readLimit('maxRows')
  const maxLength = readLimit('maxLength')
  const blockSaving = written.blockSaving?.trim().toLowerCase()
  if (blockSaving && blockSaving !== 'on' && blockSaving !== 'off') {
    problems.push(
      'The option blockSaving is wrong, so it is off. Ask your developer to set it to on, or to leave it empty.',
    )
  }
  const updates = written.updates?.trim().toLowerCase()
  if (updates && updates !== 'off') {
    problems.push(
      'The option updates is wrong. Ask your developer to set it to off, or to leave it empty.',
    )
  }

  return {
    options: {
      maxRows,
      maxLength,
      blockSaving: blockSaving === 'on',
      // Someone who wrote anything here didn't want GitHub to be asked.
      updates: !updates,
    },
    problem: problems[0],
  }
}
