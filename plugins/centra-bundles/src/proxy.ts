import type { Health } from 'sb-centra-proxy'
import {
  type AskProxy,
  type ProxyProblem,
  problemOf,
  PROXY_PROBLEMS as SHARED_PROBLEMS,
} from 'ui/lib/proxy'

/** What the field and the modal say of each problem. */
export const PROXY_PROBLEMS: Record<ProxyProblem, string> = {
  ...SHARED_PROBLEMS,
  unsupported:
    'This API has no bundles. Ask your developer to use the Storefront API.',
}

/**
 * What keeps the editor from ordering bundles, if anything. The products prove
 * that the editor has access and that Centra answers. Only the health says what
 * the connection supports.
 */
export const checkProxy = async (
  proxy: AskProxy,
): Promise<ProxyProblem | undefined> => {
  const [products, health] = await Promise.allSettled([
    proxy('products?limit=1'),
    proxy('health'),
  ])
  if (products.status === 'rejected') return problemOf(products.reason)
  if (!Array.isArray((products.value as { items?: unknown }).items))
    return 'url'
  const supports =
    health.status === 'fulfilled'
      ? (health.value as Partial<Health>).supports
      : undefined
  return supports?.bundles === false ? 'unsupported' : undefined
}
