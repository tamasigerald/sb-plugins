// Keeps what the queries read of a schema, without any text of its author.
// `bun run generate` runs it on the extract itself, which needs no token, and
// `schema.ts` on Centra's full schema.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  assertValidSchema,
  buildASTSchema,
  type DirectiveNode,
  type DocumentNode,
  type FieldDefinitionNode,
  type GraphQLNamedType,
  type GraphQLSchema,
  getNamedType,
  isInputObjectType,
  isInterfaceType,
  isObjectType,
  Kind,
  parse,
  print,
  TypeInfo,
  validate,
  visit,
  visitWithTypeInfo,
} from 'graphql'

// A path and not a URL, because the tests of a plugin run it as a page, where the
// address of this file isn't one of the disk.
export const EXTRACT = join(import.meta.dirname, '../schema/storefront.graphql')
const QUERIES = new URL('../src/storefront/queries.ts', import.meta.url)

const HEADER = `# What the queries of this package need of Centra's Storefront API.
# \`bun run schema\` and \`bun run generate\` write this file, so don't edit it.
# \`@needsMode\` isn't Centra's: it says which mode of the token a field needs.

`

export const NEEDS_MODE = 'needsMode'
const OWN_DEFINITIONS = parse(
  `directive @${NEEDS_MODE}(mode: String!) on FIELD_DEFINITION`,
).definitions

/** The queries of the package as one document. Its module can't be imported for this: it gives a new query only after its types are generated. */
export const readQueries = () =>
  Array.from(
    readFileSync(QUERIES, 'utf8').matchAll(/graphql\(`(.*?)`\)/gs),
    ([, query]) => query,
  ).join('\n')

const failWith = (problem: string, errors: readonly Error[]) => {
  if (errors.length > 0) {
    const list = errors.map(({ message }) => `- ${message}`)
    throw new Error([problem, ...list].join('\n'))
  }
}

/** Says which types the queries need, and which fields and arguments of them. */
const findUsed = (schema: GraphQLSchema, queries: DocumentNode) => {
  const types = new Set<GraphQLNamedType>()
  const paths = new Set<string>()
  const typeInfo = new TypeInfo(schema)
  const addType = () => {
    const type = getNamedType(typeInfo.getType())
    if (type) types.add(type)
  }
  visit(
    queries,
    visitWithTypeInfo(typeInfo, {
      OperationDefinition: addType,
      FragmentDefinition: addType,
      InlineFragment: addType,
      Field(node) {
        const path = `${typeInfo.getParentType()?.name}.${node.name.value}`
        paths.add(path)
        for (const { name } of node.arguments ?? []) {
          paths.add(`${path}.${name.value}`)
        }
      },
    }),
  )

  /** A type must also have what is read of its interfaces. */
  const isUsed = (typeName: string, path: string) => {
    const type = schema.getType(typeName)
    const interfaces =
      isObjectType(type) || isInterfaceType(type) ? type.getInterfaces() : []
    return [typeName, ...interfaces.map(({ name }) => name)].some((name) =>
      paths.has(`${name}.${path}`),
    )
  }

  // The loop also goes through the types that it adds.
  for (const type of types) {
    if (isInputObjectType(type)) {
      for (const field of Object.values(type.getFields())) {
        types.add(getNamedType(field.type))
      }
    }
    if (isInterfaceType(type)) {
      // An answer can have any of them, also those that no fragment names. An
      // interface without types would be `never` in the generated types.
      for (const possible of schema.getPossibleTypes(type)) types.add(possible)
    }
    if (isObjectType(type) || isInterfaceType(type)) {
      for (const field of Object.values(type.getFields())) {
        if (!isUsed(type.name, field.name)) continue
        types.add(getNamedType(field.type))
        for (const arg of field.args) {
          if (isUsed(type.name, `${field.name}.${arg.name}`)) {
            types.add(getNamedType(arg.type))
          }
        }
      }
    }
  }

  const names = new Set(Array.from(types, ({ name }) => name))
  return { isTypeUsed: (name: string) => names.has(name), isUsed }
}

/** Centra says it only in the description, and the extract has none. */
const modeOf = ({ description }: FieldDefinitionNode): DirectiveNode[] => {
  const mode = description?.value.match(
    /Required \[operating mode]\(#operating-mode\): `(\w+)`/,
  )?.[1]
  if (!mode) return []
  return [
    {
      kind: Kind.DIRECTIVE,
      name: { kind: Kind.NAME, value: NEEDS_MODE },
      arguments: [
        {
          kind: Kind.ARGUMENT,
          name: { kind: Kind.NAME, value: 'mode' },
          value: { kind: Kind.STRING, value: mode },
        },
      ],
    },
  ]
}

/** What `queries` need of `source`, in the order of `source`. */
export const extractSchema = (source: string, queries: string): string => {
  const definitions = parse(source)
  const schema = buildASTSchema(definitions)
  const document = parse(queries)
  failWith("The queries don't match the schema:", validate(schema, document))
  const { isTypeUsed, isUsed } = findUsed(schema, document)

  const isNamedTypeUsed = ({ name }: { name: { value: string } }) =>
    isTypeUsed(name.value)
  const keepUsed = <
    T extends {
      name: { value: string }
      interfaces?: readonly { name: { value: string } }[]
      fields?: readonly FieldDefinitionNode[]
    },
  >(
    type: T,
  ) => ({
    ...type,
    interfaces: type.interfaces?.filter(isNamedTypeUsed),
    fields: type.fields
      ?.filter((field) => isUsed(type.name.value, field.name.value))
      .map((field) => ({
        ...field,
        arguments: field.arguments?.filter((argument) =>
          isUsed(type.name.value, `${field.name.value}.${argument.name.value}`),
        ),
        directives: [...(field.directives ?? []), ...modeOf(field)],
      })),
  })

  const extract = visit(
    {
      ...definitions,
      definitions: definitions.definitions.filter(
        (definition) =>
          definition.kind === Kind.SCHEMA_DEFINITION ||
          ('name' in definition &&
            definition.name !== undefined &&
            isTypeUsed(definition.name.value)),
      ),
    },
    {
      SchemaDefinition: (node) => ({
        ...node,
        operationTypes: node.operationTypes.filter(({ type }) =>
          isNamedTypeUsed(type),
        ),
      }),
      ObjectTypeDefinition: keepUsed,
      InterfaceTypeDefinition: keepUsed,
      UnionTypeDefinition: (node) => ({
        ...node,
        types: node.types?.filter(isNamedTypeUsed),
      }),
      // A description. The other strings are arguments and default values.
      StringValue: (_, key) => (key === 'description' ? null : undefined),
      Directive(node) {
        if (node.name.value === 'deprecated') return { ...node, arguments: [] }
        return [NEEDS_MODE, 'oneOf'].includes(node.name.value)
          ? undefined
          : null
      },
    },
  )

  const text = print({
    ...extract,
    definitions: [...OWN_DEFINITIONS, ...extract.definitions],
  })
  try {
    assertValidSchema(buildASTSchema(parse(text)))
  } catch (error) {
    failWith('The queries read too little for a valid schema:', [
      error as Error,
    ])
  }
  return `${HEADER}${text}\n`
}

/** The extract for these queries, which can only read less than before. */
export const narrow = (extract: string, queries: string): string => {
  try {
    return extractSchema(extract, queries)
  } catch (error) {
    throw new Error(`${(error as Error).message}

schema/storefront.graphql has only what the queries read when it was written.
If something is missing from it, run \`bun run schema\`, which reads Centra's full
schema and needs the root .env.`)
  }
}

if (import.meta.main) {
  try {
    writeFileSync(EXTRACT, narrow(readFileSync(EXTRACT, 'utf8'), readQueries()))
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  }
}
