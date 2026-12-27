// What every `check:qa` shares: the settings of a QA store, what is refused, and
// an output that has nothing of the store. Each piece has its own check.
import type { Page } from '../packages/sb-centra-client/src/catalogue.ts'
import { CatalogueError } from '../packages/sb-centra-client/src/error.ts'

export type Connection = { endpoint: string; token: string }

/** What is wrong with an item. The text has nothing of the store, so the ID is apart. */
export type Problem = { id: number; problem: string }

/** Its message has nothing of the store, so it can be printed. */
export class CheckError extends Error {}

/** Refuses what isn't QA, because this must never read from production. */
export const readConnection = (
  env: Record<string, string | undefined>,
  prefix: string,
): Connection => {
  const endpoint = env[`${prefix}_ENDPOINT`]
  const token = env[`${prefix}_TOKEN`]
  if (!endpoint || !token) {
    throw new CheckError(
      `${prefix}_ENDPOINT and ${prefix}_TOKEN have to be in .env. See .env.example`,
    )
  }
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined
  if (url?.protocol !== 'https:') {
    throw new CheckError(`${prefix}_ENDPOINT must start with https://`)
  }
  // Production is at centra.com, whatever the name of the store.
  const { hostname } = url
  if (!/qa[.-]/.test(hostname) || /(^|\.)centra\.com$/.test(hostname)) {
    throw new CheckError(
      `${prefix}_ENDPOINT isn't an address of QA, such as one at centraqa.com`,
    )
  }
  return { endpoint, token }
}

/** The settings of the two APIs. Nothing is read when one of them is wrong. */
export const readConnections = (env: Record<string, string | undefined>) => ({
  storefront: readConnection(env, 'CENTRA'),
  checkout: readConnection(env, 'CENTRA_CHECKOUT'),
})

export const isSame = (one: unknown, other: unknown) =>
  JSON.stringify(one) === JSON.stringify(other)

/**
 * The ones that only one of them has or, when both have the same, the moved and
 * the repeated ones. Two lists that differ always have one.
 */
export const differentIds = (some: number[], others: number[]) => {
  const placesOf = (id: number, ids: number[]) =>
    ids.flatMap((one, at) => (one === id ? [at] : []))
  const all = [...new Set([...some, ...others])]
  const inOne = all.filter((id) => some.includes(id) !== others.includes(id))
  return inOne.length > 0
    ? inOne
    : all.filter((id) => !isSame(placesOf(id, some), placesOf(id, others)))
}

/** An ID that Centra can have and the store doesn't. */
export const NOT_IN_CENTRA = 999_999_999

/** Changes a list always in the same way, so that a failure can be repeated. */
export const mix = (ids: number[]) =>
  ids.toSorted((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101) || b - a)

/** Four at a time, so that Centra isn't busy. */
export const forEach = async <Item, Result>(
  items: Item[],
  run: (item: Item) => Promise<Result>,
) => {
  const results: Result[] = []
  for (let from = 0; from < items.length; from += 4) {
    results.push(...(await Promise.all(items.slice(from, from + 4).map(run))))
  }
  return results
}

/** The items of every page, each one once. */
export const readAll = async <Item extends { id: number }>(
  read: (query: { page: number; limit: number }) => Promise<Page<Item>>,
): Promise<Item[]> => {
  const readPage = (page: number) => read({ page, limit: 100 })
  const first = await readPage(1)
  const others = Array.from({ length: first.lastPage - 1 }, (_, at) => at + 2)
  const pages = [first, ...(await forEach(others, readPage))]
  const items = pages.flatMap((page) => page.items)
  return [...new Map(items.map((item) => [item.id, item])).values()]
}

/** What `read` gives, or what to say when a request of the README fails. */
export const tryRequest = async <Result>(
  read: () => Promise<Result>,
): Promise<{ result: Result } | { problem: string }> => {
  try {
    return { result: await read() }
  } catch (error) {
    if (error instanceof CheckError) return { problem: error.message }
    // Its message has the trace of the request, which is another one each time.
    const code = error instanceof CatalogueError ? error.code : 'unknown'
    return { problem: `the request of the README failed (${code})` }
  }
}

/** A line for each problem. The IDs are the store's, so they are only there when asked for. */
export const toLines = (problems: Problem[], withIds: boolean) =>
  [...new Set(problems.map(({ problem }) => problem))].map((problem) => {
    if (!withIds) return problem
    const same = problems.filter((one) => one.problem === problem)
    return `${problem}: ${same.map(({ id }) => id).join(', ')}`
  })

/** Runs a check and prints its problems, or `success` when it has none. */
export const runCheck = async (
  check: () => Promise<Problem[]>,
  success: string,
) => {
  try {
    const problems = await check()
    for (const line of toLines(problems, process.argv.includes('--ids'))) {
      console.error(line)
    }
    if (problems.length > 0) process.exitCode = 1
    else console.log(success)
  } catch (error) {
    const isSafe =
      error instanceof CheckError || error instanceof CatalogueError
    console.error(isSafe ? error.message : 'It failed for an unknown reason')
    process.exitCode = 1
  }
}
