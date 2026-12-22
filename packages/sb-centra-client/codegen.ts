import type { CodegenConfig } from '@graphql-codegen/cli'

const config: CodegenConfig = {
  schema: 'schema/storefront.graphql',
  documents: ['src/storefront/queries.ts'],
  importExtension: '.ts',
  generates: {
    './src/storefront/generated/': {
      preset: 'client',
      presetConfig: { fragmentMasking: false, skipIndexFile: true },
      config: { documentMode: 'string', useTypeImports: true },
    },
  },
}

export default config
