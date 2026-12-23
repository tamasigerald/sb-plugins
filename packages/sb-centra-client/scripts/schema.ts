// Reads the schema of the Storefront API from the API itself and writes it to
// `schema/storefront.graphql`. `bun run schema` gives it the QA store's settings.
import { writeFileSync } from 'node:fs'
import {
  buildClientSchema,
  getIntrospectionQuery,
  type IntrospectionQuery,
  lexicographicSortSchema,
  printSchema,
} from 'graphql'
import { TypedDocumentString } from '../src/storefront/generated/graphql.ts'
import { createRequest } from '../src/storefront/request.ts'

const HEADER = `# The schema of Centra's Storefront API, as the API describes itself.
# \`bun run schema\` writes this file, so don't edit it.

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

/** The schema in alphabetical order, so an update shows only what changed. */
export const readSchema = async ({
  endpoint = '',
  token = '',
}: {
  endpoint?: string
  token?: string
}): Promise<string> => {
  const request = createRequest({ endpoint, token })
  const schema = print(await request(QUERY, {}))

  const written = schema.toLowerCase()
  const secrets = [token, new URL(endpoint).hostname]
  if (secrets.some((secret) => written.includes(secret.toLowerCase()))) {
    throw new Error("The schema has the store's token or address")
  }
  return `${HEADER}${schema}\n`
}

if (import.meta.main) {
  try {
    const schema = await readSchema({
      endpoint: process.env.CENTRA_ENDPOINT,
      token: process.env.CENTRA_TOKEN,
    })
    writeFileSync(
      new URL('../schema/storefront.graphql', import.meta.url),
      schema,
    )
  } catch (error) {
    // Only the message: none of them has the token or the endpoint.
    console.error(error instanceof Error ? error.message : 'It failed')
    process.exitCode = 1
  }
}
