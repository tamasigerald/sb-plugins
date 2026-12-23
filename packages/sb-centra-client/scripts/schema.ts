// Reads the schema of the Storefront API from the API itself. It writes all of it
// to `storefront.full.graphql`, which git ignores, and what the queries need to
// `storefront.graphql`. `bun run schema` gives it the QA store's settings.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildClientSchema,
  getIntrospectionQuery,
  type IntrospectionQuery,
  lexicographicSortSchema,
  printSchema,
} from 'graphql'
import { TypedDocumentString } from '../src/storefront/generated/graphql.ts'
import { createRequest } from '../src/storefront/request.ts'
import { extractSchema, readQueries } from './extract.ts'

const HEADER = `# The full schema of Centra's Storefront API, as the API describes itself.
# It is Centra's text, so it isn't committed. \`bun run schema\` writes it.

`

const QUERY = new TypedDocumentString<
  IntrospectionQuery,
  Record<string, never>
>(
  getIntrospectionQuery({
    specifiedByUrl: true,
    directiveIsRepeatable: true,
    schemaDescription: true,
    inputValueDeprecation: true,
    oneOf: true,
  }),
)

/** Centra writes a default of a `Boolean` as `False`, which GraphQL can't read. */
const correctDefaults = (answer: IntrospectionQuery): IntrospectionQuery =>
  JSON.parse(JSON.stringify(answer), (_, part) => {
    const type = part?.type?.ofType ?? part?.type
    return type?.name === 'Boolean' && /^(true|false)$/i.test(part.defaultValue)
      ? { ...part, defaultValue: part.defaultValue.toLowerCase() }
      : part
  })

const print = (answer: IntrospectionQuery) => {
  try {
    return printSchema(
      lexicographicSortSchema(buildClientSchema(correctDefaults(answer))),
    )
  } catch {
    // The error of `graphql` repeats parts of the answer.
    throw new Error("Centra's answer isn't a schema")
  }
}

/** Both files are in alphabetical order, so an update shows only what changed. */
export const writeSchema = async ({
  endpoint = '',
  token = '',
  queries,
  folder,
}: {
  endpoint?: string
  token?: string
  queries: string
  folder: string
}): Promise<void> => {
  const request = createRequest({ endpoint, token })
  const schema = print(await request(QUERY, {}))

  // Before the extract, whose errors can repeat names of the schema. The extract
  // takes everything from this text, so it can't have them either.
  const written = schema.toLowerCase()
  const secrets = [token, new URL(endpoint).hostname]
  if (secrets.some((secret) => written.includes(secret.toLowerCase()))) {
    throw new Error("The schema has the store's token or address")
  }
  const extract = extractSchema(schema, queries)

  writeFileSync(join(folder, 'storefront.full.graphql'), `${HEADER}${schema}\n`)
  writeFileSync(join(folder, 'storefront.graphql'), extract)
}

if (import.meta.main) {
  try {
    await writeSchema({
      endpoint: process.env.CENTRA_ENDPOINT,
      token: process.env.CENTRA_TOKEN,
      queries: readQueries(),
      folder: join(import.meta.dirname, '../schema'),
    })
  } catch (error) {
    // Only the message: none of them has the token or the endpoint.
    console.error(error instanceof Error ? error.message : 'It failed')
    process.exitCode = 1
  }
}
