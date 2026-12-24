import { type CentraOptions, readCentraOptions } from 'ui/lib/centra-options'

/** The options of the plugin, as #3 and the README describe them. */
export type Options = CentraOptions

/** Only the first problem is said, because the field has room for one. */
export const readOptions = (
  written: Record<string, string>,
): { options: Options; problem?: string } => {
  const { options, problems } = readCentraOptions(written)
  return { options, problem: problems[0]?.text }
}
