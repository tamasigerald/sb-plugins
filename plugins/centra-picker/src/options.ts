import {
  type CentraOptions,
  createReader,
  FIX,
  readCentraOptions,
} from 'ui/lib/centra-options'
import { COPIES, type CopyName, FACTS, type ItemType, TYPES } from './types'

/** The options of the plugin, as #4 and the README describe them. */
export type Options = CentraOptions & {
  /** What an editor can choose from. A selection has one of them. */
  types: ItemType[]
  /** `undefined` when it is wrong, so that no copy is lost because of that. */
  save?: CopyName[]
  min?: number
  max?: number
}

const MOST = 10_000

const inWords = new Intl.ListFormat('en-GB')
const listFix = (values: readonly string[]) =>
  `${FIX} one or more of ${inWords.format(values)}, separated by commas.`

const WRONG = {
  types: `The option types is wrong. ${listFix(TYPES)}`,
  show: 'The option show is wrong. Only products have more to show. Ask your developer to leave it empty.',
  save: (accepted: readonly CopyName[]) =>
    `The option save is wrong. ${listFix(accepted)}`,
  limit: (name: string) =>
    `The option ${name} is wrong. ${FIX} a whole number from 1 to ${MOST}, or to leave it empty.`,
  limits: 'The option min is higher than max. Ask your developer to fix them.',
}

/** Each of the values once, or nothing when one of them isn't accepted. */
const listOf =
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

const toLimit = (text: string) =>
  /^[1-9]\d{0,4}$/.test(text) && Number(text) <= MOST ? Number(text) : undefined

/** Only the first problem is said, because the field has room for one. */
export const readOptions = (
  written: Record<string, string>,
): { options: Options; problem?: string } => {
  const { read, problems } = createReader(written)
  const types = read('types', WRONG.types, listOf(TYPES)) ?? ['product']
  // With wrong types, nobody knows what the other options could be for.
  const known = problems.length > 0 ? TYPES : types

  const hasProducts = known.includes('product')
  const centra = readCentraOptions(
    hasProducts ? written : { ...written, show: '' },
  )
  if (!hasProducts) read('show', WRONG.show, () => undefined)

  const copies = COPIES.filter((name) =>
    known.some((type) => FACTS[type].copies.includes(name)),
  )
  const isSaveWritten = !!written.save?.trim()
  const save = read('save', WRONG.save(copies), listOf(copies))
  const min = read('min', WRONG.limit('min'), toLimit)
  const max = read('max', WRONG.limit('max'), toLimit)
  const isImpossible = min !== undefined && max !== undefined && min > max
  if (isImpossible) problems.push({ name: 'min', text: WRONG.limits })

  return {
    options: {
      ...centra.options,
      // Without the right environment, nobody knows which address it is.
      proxyUrl: centra.problems.some(({ name }) => name === 'environment')
        ? undefined
        : centra.options.proxyUrl,
      types,
      save: isSaveWritten ? save : [],
      min: isImpossible ? undefined : min,
      max: isImpossible ? undefined : max,
    },
    problem: [...centra.problems, ...problems][0]?.text,
  }
}
