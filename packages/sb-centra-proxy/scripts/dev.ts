// The proxy on this computer, for a plugin that is being developed. `bun run dev`
// gives it the settings of the root `.env`, and bun serves what this file exports.
import { createProxy } from '../src/index.ts'

const { CENTRA_ENDPOINT, CENTRA_TOKEN } = process.env

export default {
  hostname: 'localhost',
  port: 3010,
  fetch: createProxy({
    env: {
      CENTRA_API: 'storefront',
      // The file only has a QA store, so both environments read it.
      QA_CENTRA_ENDPOINT: CENTRA_ENDPOINT,
      QA_CENTRA_TOKEN: CENTRA_TOKEN,
      ...process.env,
    },
  }),
}
