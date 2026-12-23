import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect } from 'node:util'
import { buildSchema, graphql } from 'graphql'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { serve } from '../test/network.ts'
import { writeSchema } from './schema.ts'

// With capital letters, because the schema could have it without them.
const TOKEN = 'Invented-Token-0001'
const ENDPOINT = 'https://centra.example.com/api'
const settings = { endpoint: ENDPOINT, token: TOKEN }

const FULL = 'storefront.full.graphql'
const EXTRACT = 'storefront.graphql'

let folder: string

/** Answers the query as an API with this schema does. */
const answerWith = (sdl: string) => async (request: Request) => {
  const { query } = (await request.json()) as { query: string }
  return Response.json(
    await graphql({ schema: buildSchema(sdl), source: query }),
  )
}

const write = async (queries: string) => {
  await writeSchema({ ...settings, queries, folder })
  const read = (file: string) => readFileSync(join(folder, file), 'utf8')
  return { full: read(FULL), extract: read(EXTRACT) }
}

/** The whole error, after checking that no file was written. */
const failureOf = async (
  options: { endpoint?: string; token?: string },
  queries = '{ shop }',
) => {
  const error = await writeSchema({ ...options, queries, folder }).then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(error).toBeInstanceOf(Error)
  expect(readdirSync(folder)).toEqual([])
  return inspect(error, { depth: null, showHidden: true })
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'schema-'))
})

afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(folder, { recursive: true })
})

test('both files are in alphabetical order, whatever the order of the answer', async () => {
  serve(
    answerWith(`
      type Query { shop: Shop, brand(name: String, id: Int): String }
      type Shop { name: String }
      enum Order { DESC ASC }
    `),
  )

  const { full, extract } = await write(
    '{ shop { name } brand(name: "One", id: 1) }',
  )

  expect(extract).toContain(`type Query {
  brand(id: Int, name: String): String
  shop: Shop
}

type Shop {
  name: String
}
`)
  expect(full).toContain(`enum Order {
  ASC
  DESC
}

type Query {
  brand(id: Int, name: String): String
  shop: Shop
}

type Shop {
  name: String
}
`)
})

test('only the full schema has the descriptions and what the queries do not read', async () => {
  serve(
    answerWith(`
      type Query {
        "What it costs."
        price(old: Int @deprecated(reason: "Not used")): String
        cost: String @deprecated(reason: "Use price")
      }
    `),
  )

  const { full, extract } = await write('{ cost }')

  expect(full).toContain('"""What it costs."""')
  expect(full).toContain('old: Int @deprecated(reason: "Not used")')
  expect(full).toContain('cost: String @deprecated(reason: "Use price")')
  expect(extract).toContain('cost: String @deprecated\n')
  expect(extract).not.toMatch(/price|What it costs|Not used/)
})

// Centra does it, and then nothing can read its schema.
test('a default of a Boolean that is written as "False" is corrected', async () => {
  const answer = answerWith(`
    type Query { shops(open: Boolean! = false, name: String = "false"): Int }
  `)
  serve(async (request) => {
    const body = await (await answer(request)).text()
    return new Response(
      body.replace('"defaultValue":"false"', '"defaultValue":"False"'),
    )
  })

  const { full, extract } = await write('{ shops(name: "", open: true) }')

  const corrected = 'shops(name: String = "false", open: Boolean! = false): Int'
  expect(full).toContain(corrected)
  expect(extract).toContain(corrected)
})

test.each([
  ['the token', TOKEN],
  ['the token in other letters', TOKEN.toUpperCase()],
  ['the endpoint', ENDPOINT],
  ['the host of the endpoint', 'CENTRA.example.com'],
])('a schema that has %s is refused, without repeating it', async (_, text) => {
  serve(answerWith(`type Query { "See ${text}" shop: String }`))

  expect(await failureOf(settings)).not.toMatch(
    /invented-token|centra\.example/i,
  )
})

test.each([
  ['refuses the token', () => new Response(TOKEN, { status: 401 })],
  [
    'refuses the query',
    () => Response.json({ errors: [{ message: `${TOKEN} at ${ENDPOINT}` }] }),
  ],
  [
    'answers with a schema that makes no sense',
    () =>
      Response.json({
        data: { __schema: { types: [{ name: `${TOKEN} at ${ENDPOINT}` }] } },
      }),
  ],
])(
  'the error has no token and no endpoint when Centra %s',
  async (_, answer) => {
    serve(async () => answer())

    expect(await failureOf(settings)).not.toMatch(
      /invented-token|centra\.example/i,
    )
  },
)

// `graphql` suggests names of the schema when a query is wrong.
test('a schema that has the token is refused before its names are in an error', async () => {
  const name = 'inventedtoken0001'
  serve(answerWith(`type Query { ${name}: String }`))

  expect(
    await failureOf({ endpoint: ENDPOINT, token: name }, `{ ${name}2 }`),
  ).not.toContain(name)
})

test('a query that the schema does not allow is named, and nothing is written', async () => {
  serve(answerWith('type Query { shop: String }'))

  expect(await failureOf(settings, '{ shop brand }')).toContain(
    'Cannot query field "brand" on type "Query"',
  )
})

test('git ignores the full schema and not the extract', () => {
  const isIgnored = (file: string) =>
    spawnSync('git', ['check-ignore', '--no-index', '--quiet', file], {
      cwd: join(import.meta.dirname, '../schema'),
    }).status === 0

  expect(isIgnored(FULL)).toBe(true)
  expect(isIgnored(EXTRACT)).toBe(false)
})

test.each([
  ['the endpoint', { token: TOKEN }],
  ['the token', { endpoint: ENDPOINT }],
  ['encryption', { endpoint: 'http://centra.example.com/api', token: TOKEN }],
])('nothing is sent without %s', async (_, options) => {
  const requests = serve(answerWith('type Query { shop: String }'))

  expect(await failureOf(options)).not.toMatch(
    /invented-token|centra\.example/i,
  )
  expect(requests).toHaveLength(0)
})
