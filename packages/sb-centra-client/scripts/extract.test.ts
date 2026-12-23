import { readFileSync } from 'node:fs'
import { buildSchema, parse, validate } from 'graphql'
import { describe, expect, test } from 'vitest'
import { EXTRACT, extractSchema, narrow, readQueries } from './extract.ts'

/** What the file says after its comments. */
const contentOf = (extract: string) => extract.replace(/^#.*\n/gm, '').trim()

const DIRECTIVE = 'directive @needsMode(mode: String!) on FIELD_DEFINITION'

test('only the types, fields and arguments of the queries are kept', () => {
  const extract = extractSchema(
    `
      type Brand { id: Int! name: String! shop: Shop }
      type Mutation { rename(id: Int!): Brand }
      type Query {
        brand(id: Int!, language: String): Brand
        shop: Shop
      }
      type Shop { id: Int! }
    `,
    'query Brand($id: Int!) { brand(id: $id) { __typename title: name } }',
  )

  expect(contentOf(extract)).toBe(`${DIRECTIVE}

type Brand {
  name: String!
}

type Query {
  brand(id: Int!): Brand
}`)
})

test('an input keeps its fields and their types, and an enum its values', () => {
  const extract = extractSchema(
    `
      input Filter { from: Date, and: [Rule!], limit: Int! = 20 }
      input Rule { key: Key!, filter: Filter }
      enum Key { NAME URI }
      enum Order { ASC DESC }
      type Query { brands(where: Filter, order: Order = ASC): Int }
      scalar Date
      scalar Money
    `,
    'query Brands($where: Filter) { brands(where: $where) }',
  )

  expect(contentOf(extract)).toBe(`${DIRECTIVE}

input Filter {
  from: Date
  and: [Rule!]
  limit: Int! = 20
}

input Rule {
  key: Key!
  filter: Filter
}

enum Key {
  NAME
  URI
}

type Query {
  brands(where: Filter): Int
}

scalar Date`)
})

test('an interface keeps every type that can be in an answer, and a union those of the fragments', () => {
  const extract = extractSchema(
    `
      interface Element { key(in: Int): String! kind: String! }
      interface Node { id: Int! }
      type Choice implements Element & Node { id: Int! key(in: Int): String! kind: String! value: Value }
      type Text implements Element { key(in: Int): String! kind: String! text: String }
      type Value { name: String }
      type Query { elements: [Element!]! found: [Found!]! }
      type Brand { name: String }
      type Category { uri: String }
      type Shop { name: String }
      union Found = Brand | Category | Shop
    `,
    `{
      elements { key(in: 1) ... on Choice { value { name } } }
      found { ... on Brand { name } ...Category }
    }
    fragment Category on Category { uri }`,
  )

  expect(contentOf(extract)).toBe(`${DIRECTIVE}

interface Element {
  key(in: Int): String!
}

type Choice implements Element {
  key(in: Int): String!
  value: Value
}

type Text implements Element {
  key(in: Int): String!
}

type Value {
  name: String
}

type Query {
  elements: [Element!]!
  found: [Found!]!
}

type Brand {
  name: String
}

type Category {
  uri: String
}

union Found = Brand | Category`)
})

const DESCRIBED = `
  "Centra's text" schema { query: Query mutation: Mutation }
  "Centra's text" directive @scope(name: String) on FIELD_DEFINITION
  "Centra's text" scalar Date @specifiedBy(url: "https://centra.example.com")
  "Centra's text" enum Key { "Centra's text" NAME OLD @deprecated(reason: "Centra's text") }
  "Centra's text" input Filter @oneOf { "Centra's text" key: Key old: Date @deprecated(reason: "Centra's text") }
  "Centra's text" interface Item { "Centra's text" id: Int }
  "Centra's text" union Found = Brand
  "Centra's text" type Mutation { id: Int }
  "Centra's text" type Brand implements Item {
    "Centra's text" id: Int
    """
    Centra's text

    Required [operating mode](#operating-mode): \`NO_SESSION\`
    """
    cost: String @scope(name: "Centra's text") @deprecated(reason: "Centra's text")
  }
  "Centra's text" type Query {
    "Centra's text" items("Centra's text" where: Filter): [Item]
    found: Found
  }
`
const READS_ALL = `query All($where: Filter) {
  items(where: $where) { id }
  found { ... on Brand { cost } }
}`

test("none of Centra's texts are kept, but the mode and what is deprecated are", () => {
  expect(contentOf(extractSchema(DESCRIBED, READS_ALL))).toBe(`${DIRECTIVE}

schema {
  query: Query
}

scalar Date

enum Key {
  NAME
  OLD @deprecated
}

input Filter @oneOf {
  key: Key
  old: Date @deprecated
}

interface Item {
  id: Int
}

union Found = Brand

type Brand implements Item {
  id: Int
  cost: String @deprecated @needsMode(mode: "NO_SESSION")
}

type Query {
  items(where: Filter): [Item]
  found: Found
}`)
})

test('an extract of an extract is the same one', () => {
  const extract = extractSchema(DESCRIBED, READS_ALL)

  expect(extractSchema(extract, READS_ALL)).toBe(extract)
})

test('a query that leaves an interface without fields is refused', () => {
  const schema = `
    interface Item { id: Int }
    type Brand implements Item { id: Int }
    type Query { item: Item }
  `

  expect(() =>
    extractSchema(schema, '{ item { ... on Brand { id } } }'),
  ).toThrow('Type Item must define one or more fields')
})

describe('without the full schema', () => {
  const extract = extractSchema(
    'type Query { brand: Brand } type Brand { id: Int name: String uri: String }',
    '{ brand { id name } }',
  )

  test('what the queries no longer read is removed', () => {
    expect(narrow(extract, '{ brand { id } }')).not.toContain('name')
  })

  test('the error says what is missing and what to run', () => {
    const add = () => narrow(extract, '{ brand { id uri } }')

    expect(add).toThrow('Cannot query field "uri" on type "Brand"')
    expect(add).toThrow('bun run schema')
  })
})

// It proves that the file is up to date, valid for every query, and without
// Centra's texts.
test('the committed extract has what the queries of this package read, and nothing else', () => {
  const committed = readFileSync(EXTRACT, 'utf8')
  const queries = readQueries()

  expect(validate(buildSchema(committed), parse(queries))).toEqual([])
  expect(extractSchema(committed, queries)).toBe(committed)
})
