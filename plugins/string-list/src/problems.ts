import type { Options } from './options'
import type { Row } from './use-rows'

export type Limits = Pick<Options, 'maxRows' | 'maxLength'>
export type Problem = {
  kind: 'too-many' | 'too-long' | 'full'
  text: string
}

const segmenter = new Intl.Segmenter()

/** As a person counts them: an emoji is one, whatever it is made of. */
export const charactersOf = (text: string) =>
  Array.from(segmenter.segment(text.trim()), ({ segment }) => segment)

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`

export const isEmpty = ({ text }: Row) => text.trim() === ''

export const countOf = (rows: Row[]) =>
  rows.filter((row) => !isEmpty(row)).length

/** "1 text", "3 texts" */
export const textsText = (count: number) => plural(count, 'text')

/** "2 of 5 texts" */
export const countText = (rows: Row[], maxRows: number) =>
  `${countOf(rows)} of ${plural(maxRows, 'text')}`

/** Next to "Add a text", in two lines where it is narrow. */
export const UNSAVED = 'Not saved until you fix the errors'

const onlySome = (maxRows: number) =>
  `Only ${plural(maxRows, 'text')} ${maxRows === 1 ? 'is' : 'are'} allowed`

/** Why Enter added nothing. The text of that row has nothing wrong. */
export const isFull = (maxRows: number): Problem => ({
  kind: 'full',
  text: onlySome(maxRows),
})

/** What is wrong with each row, by its ID. An empty row is never one too many. */
export const problemsOf = (rows: Row[], { maxRows, maxLength }: Limits) => {
  const problems = new Map<number, Problem>()
  let count = 0
  for (const row of rows) {
    if (isEmpty(row)) continue
    count += 1
    if (maxRows !== undefined && count > maxRows) {
      problems.set(row.id, { kind: 'too-many', text: onlySome(maxRows) })
      continue
    }
    const over =
      maxLength === undefined ? 0 : charactersOf(row.text).length - maxLength
    if (over > 0) {
      problems.set(row.id, {
        kind: 'too-long',
        text: `${plural(over, 'character')} too long`,
      })
    }
  }
  return problems
}
