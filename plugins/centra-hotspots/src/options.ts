import {
  type CentraOptions,
  createReader,
  FIX,
  readCentraOptions,
} from 'ui/lib/centra-options'
import { listOf, toLimit, WRONG_ITEMS } from 'ui/lib/item-options'
import { COPIES, type CopyName } from 'ui/lib/item-types'
import { VIEWS, type View } from './look'

/** The options of the plugin, as #7 and the README describe them. */
export type Options = CentraOptions & {
  /** `undefined` when it is wrong, so that no copy is lost because of that. */
  save?: CopyName[]
  /** The most products. */
  max?: number
  /** For stores that only have one. Without it, the editor chooses. */
  view?: View
}

const WRONG_VIEW = `The option view is wrong. ${FIX} list or points, or to leave it empty.`

/** Only the first problem is said, because the field has room for one. */
export const readOptions = (
  written: Record<string, string>,
): { options: Options; problem?: string } => {
  const centra = readCentraOptions(written)
  const { read, problems } = createReader(written)
  const isSaveWritten = !!written.save?.trim()
  const save = read('save', WRONG_ITEMS.save(COPIES), listOf(COPIES))
  const max = read('max', WRONG_ITEMS.limit('max'), toLimit)
  const view = read('view', WRONG_VIEW, (text) =>
    VIEWS.find((one) => one === text.toLowerCase()),
  )

  return {
    options: {
      ...centra.options,
      // Without the right environment, nobody knows which address it is.
      proxyUrl: centra.problems.some(({ name }) => name === 'environment')
        ? undefined
        : centra.options.proxyUrl,
      save: isSaveWritten ? save : [],
      max,
      view,
    },
    problem: [...centra.problems, ...problems][0]?.text,
  }
}
