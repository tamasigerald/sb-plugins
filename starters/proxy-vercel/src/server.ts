import { createProxy } from 'sb-centra-proxy'

// Vercel sends every path to this function. The settings are environment variables.
export default { fetch: createProxy() }
