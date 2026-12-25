import { FIX } from './centra-options'
import type { CopyName } from './item-types'

/** The most that the options `min` and `max` accept. */
const MOST = 10_000

const inWords = new Intl.ListFormat('en-GB')

/** How the explanation of an option that is a list goes on. */
export const listFix = (values: readonly string[]) =>
  `${FIX} one or more of ${inWords.format(values)}, separated by commas.`

export const WRONG_ITEMS = {
  save: (accepted: readonly CopyName[]) =>
    `The option save is wrong. ${listFix(accepted)}`,
  limit: (name: string) =>
    `The option ${name} is wrong. ${FIX} a whole number from 1 to ${MOST}, or to leave it empty.`,
}

/** Each of the values once, or nothing when one of them isn't accepted. */
export const listOf =
  <Value extends string>(accepted: readonly Value[]) =>
  (text: string) => {
    const values = text.split(',').map((one) => {
      const name = one.trim().toLowerCase()
      return accepted.find((value) => value.toLowerCase() === name)
    })
    return values.every((value) => value !== undefined)
      ? [...new Set(values)]
      : undefined
  }

export const toLimit = (text: string) =>
  /^[1-9]\d{0,4}$/.test(text) && Number(text) <= MOST ? Number(text) : undefined
