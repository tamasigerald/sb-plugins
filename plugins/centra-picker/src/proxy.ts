import { PROXY_PROBLEMS } from 'ui/lib/proxy'
import { FACTS, type ItemType, manyOf } from './types'

/** When there is nothing else to pick, so only a developer can help. */
export const nothingText = (types: ItemType[]) =>
  `No ${manyOf(types)} without the Storefront API. Ask your developer.`

/** When what is picked can't be read, and the field offers other types. */
export const otherTypeText = (type: ItemType) =>
  `This API has no ${FACTS[type].many}. Pick something else.`

/** What isn't supported is no problem of the proxy: it is known of the type. */
export type Problem = keyof typeof PROXY_PROBLEMS

export const isProblem = (value: unknown): value is Problem =>
  typeof value === 'string' && Object.hasOwn(PROXY_PROBLEMS, value)
