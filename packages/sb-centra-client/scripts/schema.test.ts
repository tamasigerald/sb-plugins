import { inspect } from 'node:util'
import { buildSchema, graphql } from 'graphql'
import { afterEach, expect, test, vi } from 'vitest'
import { serve } from '../test/network.ts'
import { readSchema } from './schema.ts'

const TOKEN = 'invented-token-0001'
const ENDPOINT = 'https://centra.example.com/api'
const settings = { endpoint: ENDPOINT, token: TOKEN }

/** Answers the query as an API with this schema does. */
const answerWith = (sdl: string) => async (request: Request) => {
  const { query } = (await request.json()) as { query: string }
  return Response.json(
    await graphql({ schema: buildSchema(sdl), source: query }),
  )
}

const failureOf = async (options: { endpoint?: string; token?: string }) => {
  const error = await readSchema(options).then(
    () => undefined,
    (error: unknown) => error,
  )
  expect(error).toBeInstanceOf(Error)
  return inspect(error, { depth: null, showHidden: true })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('the schema is in alphabetical order, whatever the order of the answer', async () => {
  serve(
    answerWith(`
      type Query { shop: Shop, brand(name: String, id: Int): String }
      type Shop { name: String }
      enum Order { DESC ASC }
    `),
  )

  expect(await readSchema(settings)).toContain(`enum Order {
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

test('the schema keeps the descriptions and what is deprecated', async () => {
  serve(
    answerWith(`
      type Query {
        "What it costs."
        price(old: Int @deprecated(reason: "Not used")): String
        cost: String @deprecated(reason: "Use price")
      }
    `),
  )

  const schema = await readSchema(settings)

  expect(schema).toContain('"""What it costs."""')
  expect(schema).toContain('old: Int @deprecated(reason: "Not used")')
  expect(schema).toContain('cost: String @deprecated(reason: "Use price")')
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

  expect(await readSchema(settings)).toContain(
    'shops(name: String = "false", open: Boolean! = false): Int',
  )
})

test.each([
  ['the token', TOKEN],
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
