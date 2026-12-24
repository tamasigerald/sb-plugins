import {
  type ProxyProblem,
  PROXY_PROBLEMS as SHARED_PROBLEMS,
} from 'ui/lib/proxy'
import { type ItemType, manyOf } from './types'

/** What the field says of a problem. `types` are the ones that can't be read. */
export const textOf = (problem: ProxyProblem, types: ItemType[]) =>
  problem === 'unsupported'
    ? `This API has no ${manyOf(types)}. Ask your developer to use the Storefront API.`
    : SHARED_PROBLEMS[problem]

export const isProblem = (value: unknown): value is ProxyProblem =>
  value === 'unsupported' ||
  (typeof value === 'string' && Object.hasOwn(SHARED_PROBLEMS, value))
